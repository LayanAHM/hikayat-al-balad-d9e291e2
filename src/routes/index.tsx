import { createFileRoute } from "@tanstack/react-router";
import App from "@/hikayat/App";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "حكاية البلد | Hikayat Al-Balad" },
      {
        name: "description",
        content: "دليلك القصصي والصوتي التفاعلي لاستكشاف معالم جدة التاريخية (البلد) بست لغات.",
      },
      { property: "og:title", content: "حكاية البلد | Hikayat Al-Balad" },
      {
        property: "og:description",
        content: "دليلك القصصي والصوتي التفاعلي لاستكشاف معالم جدة التاريخية (البلد) بست لغات.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: App,
});
