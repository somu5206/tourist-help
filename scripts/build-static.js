"use strict";

const fs = require("node:fs");
const path = require("node:path");

const apiBaseUrl = process.env.API_BASE_URL;
if (!apiBaseUrl) {
  throw new Error("API_BASE_URL is required to build the static frontend.");
}

let parsedApiUrl;
try {
  parsedApiUrl = new URL(apiBaseUrl);
} catch (error) {
  throw new Error("API_BASE_URL must be an absolute HTTPS URL.", { cause: error });
}
if (parsedApiUrl.protocol !== "https:") {
  throw new Error("API_BASE_URL must be an absolute HTTPS URL.");
}

const sourcePath = path.join(__dirname, "..", "idext.html");
const outputDirectory = path.join(__dirname, "..", "dist");
const marker = 'window.CAREVOYAGE_API_BASE_URL = "";';
const html = fs.readFileSync(sourcePath, "utf8");
if (!html.includes(marker)) {
  throw new Error("Could not find the API URL placeholder in idext.html.");
}

fs.mkdirSync(outputDirectory, { recursive: true });
fs.writeFileSync(
  path.join(outputDirectory, "index.html"),
  html.replace(marker, `window.CAREVOYAGE_API_BASE_URL = ${JSON.stringify(parsedApiUrl.origin)};`)
);
