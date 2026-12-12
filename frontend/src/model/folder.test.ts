import { folderNameFor } from "./folder";

describe("folderNameFor", () => {
  it("slugs the display name and stays unique", () => {
    expect(folderNameFor("Calvin cycle", [])).toBe("Calvin-cycle");
    expect(folderNameFor("Éléphant / Zèbre", [])).toBe("Elephant-Zebre");
    expect(folderNameFor("Calvin cycle", ["Calvin-cycle", "Calvin-cycle-2"])).toBe("Calvin-cycle-3");
    expect(folderNameFor("!!!", [])).toBe("map");
  });
});
