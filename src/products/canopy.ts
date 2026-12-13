import type { ProductDef, SectionDef } from "../types";
const dirs = ["front", "back", "left", "right"] as const;
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

const sections: SectionDef[] = [
  ...dirs.map(
    (d): SectionDef => ({
      id: `roof-${d}`,
      label: `Roof – ${cap(d)}`,
      group: "Canopy",
      aspect: 1.72,
      shape: "triangle",
      defaultBackground: "#ffffff",
    })
  ),
  ...dirs.map(
    (d): SectionDef => ({
      id: `valance-${d}`,
      label: `Valance – ${cap(d)}`,
      group: "Valance",
      aspect: 10,
      shape: "rect",
      defaultBackground: "#ffffff",
    })
  ),
];

export const canopy: ProductDef = {
  id: "canopy",
  title: "Custom Logo Canopy Tent",
  sku: "MVP-CANOPY",
  sections,
  options: [
    {
      id: "size",
      label: "Size",
      choices: [
        { id: "5", label: "5 × 5" },
        { id: "6.5", label: "6.5 × 6.5" },
        { id: "8", label: "8 × 8" },
      ],
    },
    {
      id: "frame",
      label: "Frame",
      choices: [
        { id: "steel", label: "Steel frame", swatch: "#8a8f98" },
        { id: "aluminum", label: "Aluminum frame", swatch: "#dfe3e8" },
      ],
    },
  ],
  // Mock Shopify variant ids: one per size|frame combination.
  variants: {
    "5|steel": "1000000007",
    "5|aluminum": "1000000008",
    "6.5|steel": "1000000001",
    "6.5|aluminum": "1000000002",
    "8|steel": "1000000003",
    "8|aluminum": "1000000004",
  },
  palette: [
    "#ffffff",
    "#111827",
    "#dc2626",
    "#2563eb",
    "#16a34a",
    "#f59e0b",
    "#7c3aed",
    "#0ea5e9",
  ],
  fonts: ["Arial", "Georgia", "Impact", "Courier New", "Trebuchet MS"],
  // Files live in /public. Spaces are fine (the URL is encoded at load time). Edit the 2nd/3rd file names below.
  modelOption: "size",
  models: {
    "5": {
      url: "/Tent_5_5.glb",
      feet: 5,
      frameMeshPattern: "leg|frame|pole|truss",
    },
    "6.5": {
      url: "/Tent 6.5_6.5.glb",
      feet: 6.5,
      frameMeshPattern: "leg|frame|pole|truss",
    },
    "8": {
      url: "/Tent_8_8.glb",
      feet: 8,
      frameMeshPattern: "leg|frame|pole|truss",
    },
  },
};
