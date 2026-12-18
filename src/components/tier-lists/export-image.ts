"use client";

import { ITEM_SIZE_PX, itemsIn, LABEL_WIDTH_PX, readableTextColor, type TierItemDTO, type TierListViewDTO } from "@/lib/tier-lists";

const WIDTH = 1280;
const PAD = 24;
const GAP = 4;
const ROW_BG = "#1a1a17";
const PAGE_BG = "#0f0f0d";
const TILE_BG = "#2a2a2e";
/** Browser canvas limits (iOS Safari is the strictest: about 16.7 million pixels in all). */
const MAX_SIDE = 16_000;
const MAX_AREA = 16_000_000;

function fontStack() {
  return typeof document === "undefined" ? "system-ui, sans-serif" : getComputedStyle(document.body).fontFamily || "system-ui, sans-serif";
}

/** Splits text into lines that fit `maxWidth`, breaking long words too. */
function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const candidate = line ? `${line} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        line = candidate;
        continue;
      }
      if (line) lines.push(line);
      line = "";
      let rest = word;
      while (ctx.measureText(rest).width > maxWidth && rest.length > 1) {
        let cut = rest.length - 1;
        while (cut > 1 && ctx.measureText(rest.slice(0, cut)).width > maxWidth) cut -= 1;
        lines.push(rest.slice(0, cut));
        rest = rest.slice(cut);
      }
      line = rest;
    }
    lines.push(line);
  }
  return lines;
}

function drawCentered(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, w: number, h: number, size: number, weight: number, color: string, maxLines: number) {
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  let px = size;
  let lines: string[] = [];
  for (; px >= 9; px -= 1) {
    ctx.font = `${weight} ${px}px ${fontStack()}`;
    lines = wrap(ctx, text, w - 8);
    if (lines.length <= maxLines && lines.length * px * 1.15 <= h - 4) break;
  }
  if (lines.length > maxLines) {
    lines = lines.slice(0, maxLines);
    let last = lines[maxLines - 1]!;
    while (last.length > 1 && ctx.measureText(`${last}…`).width > w - 8) last = last.slice(0, -1);
    lines[maxLines - 1] = `${last.trimEnd()}…`;
  }
  const lineHeight = px * 1.15;
  const top = y + h / 2 - ((lines.length - 1) * lineHeight) / 2;
  lines.forEach((line, i) => ctx.fillText(line, x + w / 2, top + i * lineHeight, w - 4));
}

async function loadPictures(listId: string, items: TierItemDTO[]): Promise<Map<string, ImageBitmap>> {
  const pictures = new Map<string, ImageBitmap>();
  const queue = items.filter((i) => i.image);
  const worker = async () => {
    for (let item = queue.shift(); item; item = queue.shift()) {
      try {
        const res = await fetch(`/api/tier-lists/${listId}/images/${item.id}`, { credentials: "same-origin" });
        if (res.ok) pictures.set(item.id, await createImageBitmap(await res.blob()));
      } catch {
        // Drawn as a caption-only tile.
      }
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  return pictures;
}

/** The list as a PNG, laid out like the page: title, each tier with its items, and optionally the unranked pool. */
export async function renderTierListImage(view: TierListViewDTO, options: { includeUnranked: boolean }): Promise<Blob> {
  const { list, tiers, items } = view;
  const { settings } = list;
  const size = ITEM_SIZE_PX[settings.itemSize];
  const caption = settings.captions === "below" ? 16 : 0;
  const tileH = size + caption;
  const labelW = LABEL_WIDTH_PX[settings.labelWidth];
  const areaW = WIDTH - PAD * 2 - labelW;
  const perRow = Math.max(1, Math.floor((areaW - GAP) / (size + GAP)));

  const rows = [
    ...tiers.map((t) => ({ label: t.label, note: t.note, color: t.color, items: itemsIn(items, t.id) })),
    ...(options.includeUnranked && itemsIn(items, null).length ? [{ label: "Unranked", note: "", color: "#3f3f46", items: itemsIn(items, null) }] : []),
  ];
  const rowHeights = rows.map((r) => Math.max(size + GAP * 2, Math.ceil(Math.max(1, r.items.length) / perRow) * (tileH + GAP) + GAP, r.note ? 72 : 0));
  const headerH = list.description ? 84 : 64;
  const height = headerH + rowHeights.reduce((a, b) => a + b + 1, 0) + PAD;
  // Sharp (2×) when it fits; a very long list is drawn smaller instead of being cut off.
  const scale = Math.min(2, MAX_SIDE / height, Math.sqrt(MAX_AREA / (WIDTH * height)));

  const canvas = document.createElement("canvas");
  canvas.width = Math.floor(WIDTH * scale);
  canvas.height = Math.floor(height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Your browser couldn't draw the image.");
  ctx.scale(scale, scale);
  ctx.fillStyle = PAGE_BG;
  ctx.fillRect(0, 0, WIDTH, height);

  const font = fontStack();
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#ffffff";
  ctx.font = `700 26px ${font}`;
  ctx.fillText(list.name, PAD, PAD + 22, WIDTH - PAD * 2);
  if (list.description) {
    ctx.fillStyle = "rgba(255,255,255,0.6)";
    ctx.font = `400 14px ${font}`;
    ctx.fillText(list.description.split("\n")[0]!, PAD, PAD + 46, WIDTH - PAD * 2);
  }

  const pictures = await loadPictures(list.id, rows.flatMap((r) => r.items));
  let y = headerH;
  rows.forEach((row, index) => {
    const h = rowHeights[index]!;
    ctx.fillStyle = row.color;
    ctx.fillRect(PAD, y, labelW, h);
    const text = readableTextColor(row.color);
    const labelH = row.note ? h * 0.6 : h;
    drawCentered(ctx, row.label || " ", PAD, y, labelW, labelH, Math.min(34, labelW * 0.36), 700, text, 3);
    if (row.note) drawCentered(ctx, row.note, PAD, y + labelH - 8, labelW, h - labelH, 11, 400, text, 3);
    ctx.fillStyle = ROW_BG;
    ctx.fillRect(PAD + labelW, y, areaW, h);
    row.items.forEach((item, i) => {
      const x = PAD + labelW + GAP + (i % perRow) * (size + GAP);
      const top = y + GAP + Math.floor(i / perRow) * (tileH + GAP);
      const bg = item.color ?? TILE_BG;
      ctx.fillStyle = bg;
      ctx.fillRect(x, top, size, size);
      const picture = pictures.get(item.id);
      if (picture) {
        const fit = settings.imageFit === "cover" ? Math.max : Math.min;
        const k = fit(size / picture.width, size / picture.height);
        const w = picture.width * k;
        const hh = picture.height * k;
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, top, size, size);
        ctx.clip();
        ctx.drawImage(picture, x + (size - w) / 2, top + (size - hh) / 2, w, hh);
        ctx.restore();
      } else {
        drawCentered(ctx, item.name || "?", x, top, size, size, Math.min(size * 0.32, 26), 600, readableTextColor(bg), 5);
      }
      if (picture && item.name && settings.captions !== "hidden") {
        if (settings.captions === "below") {
          ctx.fillStyle = "rgba(0,0,0,0.55)";
          ctx.fillRect(x, top + size, size, caption);
          drawCentered(ctx, item.name, x, top + size, size, caption, 11, 500, "#ffffff", 1);
        } else {
          ctx.fillStyle = "rgba(0,0,0,0.6)";
          ctx.fillRect(x, top + size - 16, size, 16);
          drawCentered(ctx, item.name, x, top + size - 16, size, 16, 11, 500, "#ffffff", 1);
        }
      }
    });
    y += h + 1;
  });
  for (const picture of pictures.values()) picture.close();

  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Your browser couldn't make the image."))), "image/png"));
}
