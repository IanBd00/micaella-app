import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Micaella · 7º Período Medicina UVV (ABL)",
    short_name: "Micaella ABL",
    description:
      "Organizador visual de aulas, tutorias do Canva e revisão semanal por flashcards para o 7º período de Medicina UVV.",
    start_url: "/",
    display: "standalone",
    background_color: "#F8F6F1",
    theme_color: "#0F5C52",
    orientation: "any",
    lang: "pt-BR",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
      {
        src: "/icons/apple-touch-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  };
}
