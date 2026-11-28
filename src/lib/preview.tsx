import { readFile } from "node:fs/promises";
import path from "node:path";
import satori from "satori";
import sharp from "sharp";
import type { Order } from "@/lib/orders/types";

type Font = { name: string; data: ArrayBuffer; weight: 400 | 500 | 600; style: "normal" | "italic" };

let fonts: Font[] | null = null;

async function loadFonts(): Promise<Font[]> {
  if (fonts) return fonts;
  const dir = path.join(process.cwd(), "public/fonts");
  const file = async (name: string) => {
    const buffer = await readFile(path.join(dir, name));
    return buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) as ArrayBuffer;
  };
  fonts = [
    { name: "Inter", data: await file("Inter-Regular.ttf"), weight: 400, style: "normal" },
    { name: "Inter", data: await file("Inter-Medium.ttf"), weight: 500, style: "normal" },
    { name: "Instrument Serif", data: await file("InstrumentSerif-Regular.ttf"), weight: 400, style: "normal" },
    { name: "Instrument Serif", data: await file("InstrumentSerif-Italic.ttf"), weight: 400, style: "italic" },
  ];
  return fonts;
}

function frameColor(variantId: string): string {
  if (variantId === "red-oak") return "#8a5a3a";
  if (variantId === "white") return "#f7f4ef";
  return "#1c1c1c";
}

export async function renderProofPng(order: Order): Promise<Buffer> {
  const fontList = await loadFonts();
  const headline = order.personalization.headline || "For you";
  const body = order.personalization.body || order.personalization.cardMessage;
  const italic = order.lettering !== "block";
  const fontFamily = order.lettering === "block" ? "Inter" : "Instrument Serif";
  const border = order.sku === "framed-print" ? frameColor(order.variantId) : "#e7e0d6";
  const svg = await satori(
    <div
      style={{
        width: "800px",
        height: "1000px",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#f3eee6",
      }}
    >
      <div
        style={{
          width: "560px",
          height: "760px",
          display: "flex",
          background: border,
          padding: order.sku === "framed-print" ? "28px" : "0px",
        }}
      >
        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            background: "#fbf7f1",
            padding: "48px",
          }}
        >
          <div
            style={{
              display: "flex",
              fontFamily,
              fontStyle: italic ? "italic" : "normal",
              fontSize: headline.length > 22 ? 42 : 54,
              color: "#2a2118",
              lineHeight: 1.15,
            }}
          >
            {headline}
          </div>
          {body ? (
            <div
              style={{
                display: "flex",
                marginTop: "28px",
                fontFamily: "Inter",
                fontSize: 22,
                lineHeight: 1.4,
                color: "#5c5148",
              }}
            >
              {body.slice(0, 280)}
            </div>
          ) : null}
        </div>
      </div>
    </div>,
    { width: 800, height: 1000, fonts: fontList },
  );
  return sharp(Buffer.from(svg)).png().toBuffer();
}
