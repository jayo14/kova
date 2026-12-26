import { createCn } from "cn/config";

/* The type scale in globals.css. Without this the merger reads these as text
   colours and throws away the real colour beside them. */
export const cn = createCn({
  extend: {
    classGroups: {
      "font-size": [{ text: ["display", "h1", "h2", "h3", "h4", "body-lg", "body", "body-sm", "caption", "label", "button", "mono"] }],
    },
  },
});
