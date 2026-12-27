// ============================================================
//  SHOP SETTINGS — edit these to make the store yours
// ============================================================
window.SHOP = {
  name: "Sink's Depot",
  tagline: "Custom 3D-printed vial storage. Standard boxes from $5, with custom colors, brands and logos.",
  logo: "images/logo.png",
  currency: "USD",
  locale: "en-US",

  // Where order and custom-request emails go.
  email: "mikesinklear@gmail.com",

  // Optional: a free Formspree form endpoint (https://formspree.io) so orders
  // arrive in your inbox without opening the customer's mail app.
  formEndpoint: "https://formspree.io/f/xjyrjrly",

  shipping: {
    flatRate: 12.0,
    freeOver: 100.0,
  },

  // Product shown in the big spotlight on the home page. Use a product id from products.js.
  featuredProductId: "tide-roller",

  // No separate material upgrade yet. Add entries here if you start charging for them.
  materials: [],

  // Case colors, offered on every Standard Box. The first one is picked when the page opens.
  colors: [
    { id: "red", label: "Red", hex: "#c8102e" },
    { id: "pink", label: "Pink", hex: "#e0307a" },
    { id: "light-pink", label: "Light Pink", hex: "#f8bfd4" },
    { id: "orange", label: "Orange", hex: "#f0702a" },
    { id: "yellow", label: "Yellow", hex: "#ffe01b" },
    { id: "gold", label: "Gold", hex: "#c9a227" },
    { id: "green", label: "Green", hex: "#2fa84f" },
    { id: "mint", label: "Mint", hex: "#9fd8b0" },
    { id: "teal", label: "Teal", hex: "#3ec6c6" },
    { id: "cyan", label: "Cyan", hex: "#19b5d8" },
    { id: "blue", label: "Blue", hex: "#1f5fd6" },
    { id: "lavender", label: "Lavender", hex: "#b9a3e3" },
    { id: "purple", label: "Purple", hex: "#6a2cb8" },
    { id: "white", label: "White", hex: "#ffffff" },
    { id: "gray", label: "Gray", hex: "#8a8d90" },
    { id: "black", label: "Black", hex: "#1c1c1c" },
    { id: "rainbow", label: "Rainbow (color changing)", hex: "linear-gradient(135deg, #e5262b, #f58a1f, #ffe01b, #2fa84f, #1f5fd6, #8a3ab9)" },
  ],

  social: {
    tiktok: { label: "@sinksdepot", url: "https://www.tiktok.com/@sinksdepot" },
    telegram: { label: "@sinksdepot", url: "https://t.me/sinksdepot" },
  },
};
