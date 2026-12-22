import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { validMedia } from "./media.mjs";
import { maxUploadBytes } from "./limits.js";
test("Media checks declared type, header and byte limit",()=>{
  const photo = readFileSync("public/jett.webp");
  assert(validMedia(photo,"image/webp"));
  assert(validMedia(readFileSync("public/dota.jpg"),"image/jpeg"));
  assert(!validMedia(photo,"image/png"));
  assert(!validMedia(Buffer.from("fixture"),"application/pdf"));
  assert(!validMedia(Buffer.alloc(0),"image/jpeg"));
  assert(!validMedia(Buffer.concat([photo,Buffer.alloc(maxUploadBytes)]),"image/webp"));
});
