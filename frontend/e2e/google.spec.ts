import { expect, test, type Page } from "@playwright/test";
import { createMap } from "./helpers";

/** Google's script and REST API are stubbed (D37): no real account is touched. */
async function stubGoogle(page: Page) {
  await page.route("https://accounts.google.com/gsi/client", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: `window.google = { accounts: { oauth2: {
        initTokenClient: (cfg) => ({ requestAccessToken: () => setTimeout(() => cfg.callback({ access_token: "e2e-token", expires_in: 3600 })) }),
        revoke: () => {},
      } } };`,
    }),
  );
  const files: { id: string; name: string; parent: string; folder: boolean; body: string }[] = [];
  let n = 0;
  await page.route("https://www.googleapis.com/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const json = (v: unknown) => route.fulfill({ contentType: "application/json", body: JSON.stringify(v) });
    if (req.headers().authorization !== "Bearer e2e-token") return route.fulfill({ status: 401, body: "" });
    if (url.pathname === "/drive/v3/files" && req.method() === "GET") {
      const q = url.searchParams.get("q") ?? "";
      const parent = /'([^']+)' in parents/.exec(q)?.[1];
      const name = /name='([^']*)'/.exec(q)?.[1];
      const folder = q.includes("mimeType='application/vnd.google-apps.folder'") ? true : q.includes("mimeType!=") ? false : null;
      return json({ files: files.filter((f) => f.parent === parent && (!name || f.name === name) && (folder === null || f.folder === folder)) });
    }
    if (url.pathname === "/drive/v3/files" && req.method() === "POST") {
      const meta = req.postDataJSON() as { name: string; parents: string[] };
      files.push({ id: `id${++n}`, name: meta.name, parent: meta.parents[0], folder: true, body: "" });
      return json({ id: `id${n}` });
    }
    if (url.pathname === "/upload/drive/v3/files") {
      const body = req.postData() ?? "";
      const meta = JSON.parse(/\r\n\r\n(\{.*?\})\r\n/.exec(body)![1]) as { name: string; parents: string[] };
      files.push({ id: `id${++n}`, name: meta.name, parent: meta.parents[0], folder: false, body: body.split("\r\n\r\n")[2].replace(/\r\n--\w+--$/, "") });
      return json({});
    }
    const file = files.find((f) => url.pathname.endsWith(`/${f.id}`));
    if (!file) return route.fulfill({ status: 404, body: "" });
    if (req.method() === "PATCH") file.body = req.postData() ?? "";
    return route.fulfill({ body: file.body });
  });
  return files;
}

test("connects to Drive and saves maps under MindMapTool/<Map>/", async ({ page }) => {
  const files = await stubGoogle(page);
  await page.goto("./");
  await page.getByRole("button", { name: "Connect Google Drive" }).click();
  await expect(page.getByRole("button", { name: "Disconnect Google Drive" })).toBeVisible();
  await createMap(page, "Drive map");
  const mapFile = () => {
    const app = files.find((f) => f.name === "MindMapTool");
    const folder = files.find((f) => f.name === "Drive-map" && f.parent === app?.id);
    const body = files.find((f) => f.name === "map.json" && f.parent === folder?.id)?.body;
    return body ? (JSON.parse(body) as { version: number; name: string }) : null;
  };
  // a new map goes to Drive at once
  await expect.poll(mapFile).toMatchObject({ version: 0, name: "Drive map" });
  // a save after an edit bumps the version counter (D30)
  await page.getByLabel("Title", { exact: true }).fill("Renamed");
  await page.getByRole("button", { name: "Save now" }).click();
  await expect(page.getByText("Saved to Google Drive")).toBeVisible();
  await expect.poll(mapFile).toMatchObject({ version: 1, name: "Renamed" });
});
