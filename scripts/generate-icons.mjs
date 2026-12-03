import sharp from "sharp";
import { readFile } from "node:fs/promises";

const icon = await readFile("public/icons/icon.svg");
const maskable = await readFile("public/icons/icon-maskable.svg");

const jobs = [
  { svg: icon, size: 192, out: "public/icons/icon-192.png" },
  { svg: icon, size: 512, out: "public/icons/icon-512.png" },
  { svg: maskable, size: 192, out: "public/icons/icon-192-maskable.png" },
  { svg: maskable, size: 512, out: "public/icons/icon-512-maskable.png" },
  { svg: maskable, size: 180, out: "public/apple-touch-icon.png" },
  { svg: maskable, size: 32, out: "public/favicon-32.png" },
];

for (const job of jobs) {
  await sharp(job.svg, { density: 384 })
    .resize(job.size, job.size, { fit: "cover" })
    .png()
    .toFile(job.out);
  console.log("wrote", job.out);
}
