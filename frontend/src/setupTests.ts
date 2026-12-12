import "@testing-library/jest-dom/vitest";
import "./i18n";

// jsdom has no object URLs.
if (!URL.createObjectURL) {
  URL.createObjectURL = () => "blob:test";
  URL.revokeObjectURL = () => {};
}
