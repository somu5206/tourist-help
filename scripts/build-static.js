"use strict";

const fs = require("node:fs");
const path = require("node:path");

const sourcePath = path.join(__dirname, "..", "idext.html");
const outputDirectory = path.join(__dirname, "..", "dist");
const marker = 'window.CAREVOYAGE_API_BASE_URL = ""; window.CAREVOYAGE_API_ENABLED = true;';
const html = fs.readFileSync(sourcePath, "utf8");
if (html.split(marker).length !== 2) {
  throw new Error("Could not find exactly one static deployment marker in idext.html.");
}

fs.mkdirSync(outputDirectory, { recursive: true });
fs.writeFileSync(
  path.join(outputDirectory, "index.html"),
  html.replace(marker, 'window.CAREVOYAGE_API_BASE_URL = ""; window.CAREVOYAGE_API_ENABLED = false;')
);
