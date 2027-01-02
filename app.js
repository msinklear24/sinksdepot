(() => {
  const S = window.SHOP;
  const P = window.PRODUCTS;
  const $ = (sel, root = document) => root.querySelector(sel);
  const main = $("#main");
  const money = (n) => new Intl.NumberFormat(S.locale, { style: "currency", currency: S.currency }).format(n);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const byId = (id) => P.find((p) => p.id === id);
  // Products can carry their own color list (e.g. TPU caps); otherwise the shop-wide colors apply.
  const colorsFor = (p) => (p && Array.isArray(p.colors) && p.colors.length ? p.colors : S.colors);
  const colorById = (id) => S.colors.find((c) => c.id === id) || P.flatMap((p) => p.colors || []).find((c) => c.id === id);
  const matById = (id) => S.materials.find((m) => m.id === id);
  const hasPrice = (p) => typeof p.price === "number";
  // Pack-size products (e.g. vial caps) carry a list of packs; the card shows the cheapest one.
  const hasPacks = (p) => Array.isArray(p.packs) && p.packs.length > 0;
  const packById = (p, id) => (hasPacks(p) ? p.packs.find((k) => k.id === id) || p.packs[0] : null);
  // Mix & match: a pack split across colors, stored on the cart line as { colorId: count }.
  const canMix = (p) => p && p.mixAndMatch && hasPacks(p);
  const packCount = (p, packId) => parseInt(packById(p, packId)?.id, 10) || 0;
  const mixText = (mix) => Object.entries(mix || {}).filter(([, n]) => n > 0)
    .map(([id, n]) => `${colorById(id)?.label || id} ×${n}`).join(", ");
  // Personalized products (e.g. syringe clips): the typed names are stored on the cart line, one per piece.
  const namesText = (l) => {
    if (!Array.isArray(l.names) || !l.names.length) return "";
    const counts = new Map();
    l.names.forEach((n) => counts.set(n, (counts.get(n) || 0) + 1));
    return (counts.size > 1 ? "Names: " : "Name: ") + [...counts].map(([n, c]) => (c > 1 ? `${n} ×${c}` : n)).join(", ");
  };
  // Two-color products (syringe clips): clip color and text color, chosen separately.
  const clipColor = (p, id) => p.clipColors.find((c) => c.id === id);
  const clipText = (l) => {
    const p = byId(l.id);
    if (!p?.clipColors) return "";
    const pick = (k) => (clipColor(p, l[k]) || clipColor(p, p.clipDefaults[k])).label;
    return `${pick("clip")} clip, ${pick("text")} text`;
  };
  // Standard boxes take two colors: one for the lid and base, one for the insert and latches.
  // A product can rename the second one with accentParts (e.g. a case with no separate insert).
  const twoTone = (p) => Boolean(p && p.category === "Standard Boxes" && p.options);
  const accentParts = (p) => p.accentParts || "Insert & latches";
  const lineColorLabel = (l) => {
    if (l.color === "mix") return `Mix: ${mixText(l.mix)}`;
    const box = byId(l.id);
    if (twoTone(box) && l.color && l.accent) return `Lid & base: ${colorById(l.color)?.label || l.color}, ${accentParts(box)}: ${colorById(l.accent)?.label || l.accent}`;
    const c = l.color ? colorById(l.color) : null;
    return c ? c.label + (c.madeToOrder ? " (made to order)" : "") : "";
  };
  const shipStatus = (p, colorId, mix) => {
    if (!p.readyToShip) return p.stock === null || p.stock === undefined ? "Made to order" : p.stock === 0 ? "Sold out" : `${p.stock} in stock`;
    const mto = colorId === "mix"
      ? Object.entries(mix || {}).some(([id, n]) => n > 0 && colorById(id)?.madeToOrder)
      : colorById(colorId)?.madeToOrder;
    return mto ? "Made to order" : "Ready to ship now!";
  };
  const priceText = (p) => (!hasPrice(p) ? "Request a quote" : hasPacks(p) ? `From ${money(Math.min(...p.packs.map((k) => k.price)))}` : money(p.price));

  // ---------- Branding & footer ----------
  $("#logo").innerHTML = `<img src="${esc(S.logo)}" alt="${esc(S.name)}" />`;
  $("#footer-name").innerHTML = `<img class="footer-logo" src="${esc(S.logo)}" alt="${esc(S.name)}" /><br>${esc(S.name)}`;
  $("#footer-tagline").textContent = S.tagline;
  $("#copyright").textContent = `© ${new Date().getFullYear()} ${S.name}. All rights reserved.`;
  document.title = S.name;
  const footerLinks = $(".footer-links");
  if (footerLinks && S.social) {
    Object.entries(S.social).forEach(([name, s]) => {
      if (!s || !s.url) return;
      const a = document.createElement("a");
      a.href = s.url;
      a.target = "_blank";
      a.rel = "noopener";
      a.textContent = name.charAt(0).toUpperCase() + name.slice(1);
      footerLinks.appendChild(a);
    });
  }

  // ---------- Cart (localStorage) ----------
  const CART_KEY = "sinks-depot-cart";
  const readCart = () => {
    try { return JSON.parse(localStorage.getItem(CART_KEY)) || []; } catch { return []; }
  };
  const saveCart = (items) => {
    try { localStorage.setItem(CART_KEY, JSON.stringify(items)); } catch {}
    updateCartCount();
  };
  let cart = readCart().filter((l) => byId(l.id) && hasPrice(byId(l.id)));

  const unitPrice = (line) => {
    const p = byId(line.id);
    if (!p || !hasPrice(p)) return 0;
    if (hasPacks(p)) return packById(p, line.pack).price;
    return p.price + (p.options && line.material ? matById(line.material)?.extra || 0 : 0);
  };
  const cartSubtotal = () => cart.reduce((sum, l) => sum + unitPrice(l) * l.qty, 0);
  const shippingFor = (sub) => (sub === 0 || sub >= S.shipping.freeOver ? 0 : S.shipping.flatRate);
  const cartCount = () => cart.reduce((n, l) => n + l.qty, 0);

  function updateCartCount() {
    const el = $("#cart-count");
    el.textContent = cartCount();
    el.dataset.zero = String(cartCount() === 0);
  }

  function addToCart(line) {
    const key = [line.id, line.color || "", line.material || "", line.pack || "", line.mix ? JSON.stringify(line.mix) : "", ...(line.names ? [JSON.stringify(line.names)] : []), ...(line.clip ? [line.clip, line.text] : []), ...(line.accent ? [line.accent] : [])].join("|");
    const p = byId(line.id);
    const existing = cart.find((l) => l.key === key);
    const max = p.stock ?? 99;
    const next = Math.min((existing?.qty || 0) + line.qty, max);
    if (existing) existing.qty = next;
    else cart.push({ key, ...line, qty: next });
    saveCart(cart);
    toast(`Added ${p.name} to your cart`, true);
  }

  // ---------- Toast ----------
  let toastTimer;
  function toast(msg, link = false) {
    const t = $("#toast");
    t.innerHTML = `<span>${esc(msg)}</span>${link ? '<a href="#/cart">View cart</a>' : ""}`;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), 2800);
  }

  // ---------- Art: real photo if provided, otherwise a simple placeholder ----------
  const PALETTE = ["#ffc31f", "#f26b1d", "#141210", "#fff1c7"];
  function photo(p) {
    const img = p.images && p.images[0];
    if (img) return `<img src="${esc(img)}" alt="${esc(p.name)}" loading="lazy" />`;
    return `<svg viewBox="0 0 300 300" role="img" aria-label="${esc(p.name)} placeholder" style="background:${PALETTE[3]}"><rect x="80" y="80" width="140" height="140" rx="12" fill="${PALETTE[0]}" stroke="${PALETTE[2]}" stroke-width="4"/></svg>`;
  }

  // Silent looping product video (muted so it can autoplay on phones). Click it for full screen with controls.
  const videoShot = (src) => `<figure class="shot"><video src="${esc(src)}" autoplay muted loop playsinline preload="metadata" tabindex="0" role="button" aria-label="Open video full screen"></video></figure>`;

  const stockBadge = (p) => {
    if (p.stock === null || p.stock === undefined) return "";
    if (p.stock === 0) return `<span class="badge out">Sold out</span>`;
    if (p.stock <= 3) return `<span class="badge low">Only ${p.stock} left</span>`;
    return "";
  };

  const productCard = (p, label) => `
    <a class="card" href="#/product/${esc(p.id)}">
      <div class="card-img">${photo(p)}${stockBadge(p)}</div>
      <div class="card-body">
        <div><h3>${esc(p.name)}</h3><div class="cat">${esc(p.category)}</div></div>
        <div class="price${label ? " custom-label" : ""}">${esc(label || priceText(p))}</div>
      </div>
    </a>`;

  // ---------- Views ----------
  const views = {};

  views.home = () => {
    const spot = P.find((p) => p.id === S.featuredProductId);
    const others = P.filter((p) => p.featured && (!spot || p.id !== spot.id));
    const spotlight = spot ? `
      <section class="spotlight" aria-label="Featured product">
        <div class="spot-gallery">
          ${spot.video ? videoShot(spot.video) : ""}
          ${(spot.images || []).map((src) => `<figure class="shot"><img src="${esc(src)}" alt="${esc(spot.name)}" loading="lazy" /></figure>`).join("")}
        </div>
        <div class="spot-info">
          <p class="page-kicker">Featured</p>
          <h2>${esc(spot.name)}</h2>
          <p>${esc(spot.description)}</p>
          <a class="btn" href="#/product/${esc(spot.id)}">View ${esc(spot.name)}</a>
        </div>
      </section>` : "";
    return `
      <section class="hero">
        <div>
          <h1>${esc(S.name)}</h1>
          <p>${esc(S.tagline)}</p>
          <div class="hero-actions">
            <a class="btn" href="#/shop">See the cases</a>
            <a class="btn secondary" href="#/custom">Start an order</a>
          </div>
        </div>
        <div class="hero-art"><img src="${esc(S.logo)}" alt="" /></div>
      </section>
      <section class="perks">
        <div class="perk"><strong>Made to order</strong><span>Each box is printed after your order is confirmed and paid by invoice.</span></div>
        <div class="perk"><strong>Your colors, your logo</strong><span>Standard boxes come in your pick of colors. Lid art and brands are built to spec.</span></div>
        <div class="perk"><strong>Sized to your gear</strong><span>Inserts fit your vials, pens and syringes.</span></div>
      </section>
      ${spotlight}
      <section>
        <div class="section-head"><h2>Featured</h2><a href="#/shop">See all →</a></div>
        <div class="grid">${others.map((p) => productCard(p)).join("")}</div>
      </section>`;
  };

  const isPortfolio = (p) => p.category === "Custom Cases";

  views.shop = (params) => {
    const cats = ["Standard Boxes", "Tools", "Custom Cases", "Vial Caps", "Hype Chains", "LED Lightboxes"];
    const active = params.get("cat") || "All";
    const q = (params.get("q") || "").toLowerCase();
    const sort = params.get("sort") || "featured";
    let list = P.filter((p) => (active === "All" ? !isPortfolio(p) : p.category === active) &&
      (!q || (p.name + " " + p.description).toLowerCase().includes(q)));
    if (sort === "name") list.sort((a, b) => a.name.localeCompare(b.name));
    const chipHref = (c) => `#/shop?cat=${encodeURIComponent(c)}&sort=${sort}${q ? "&q=" + encodeURIComponent(q) : ""}`;
    return `
      <h1 class="page-title">Shop</h1>
      <div class="toolbar">
        <div class="chips">
          ${["All", ...cats].map((c) => `<a class="chip" aria-pressed="${c === active}" href="${chipHref(c)}" style="text-decoration:none">${esc(c)}</a>`).join("")}
        </div>
        <input class="search" type="search" placeholder="Search…" value="${esc(q)}" aria-label="Search products" id="search" />
        <select id="sort" aria-label="Sort">
          <option value="featured" ${sort === "featured" ? "selected" : ""}>Featured</option>
          <option value="name" ${sort === "name" ? "selected" : ""}>Name</option>
        </select>
      </div>
      ${list.length ? `<div class="grid">${list.map((p) => productCard(p)).join("")}</div>` : `<p class="empty">Nothing matches that search yet.</p>`}`;
  };

  views.product = (id) => {
    const p = byId(id);
    if (!p) return views.notFound();
    // Products with a photo per color show one big photo that follows the color picker.
    const perColor = p.options && colorsFor(p)[0].image;
    const gallery = perColor
      ? `<figure class="shot"><img id="main-shot" src="${esc(colorsFor(p)[0].image)}" alt="${esc(p.name)}" /></figure>`
      : (p.video ? videoShot(p.video) : "") + (p.images && p.images.length ? p.images : [null])
      .map((src, i) => `<figure class="shot">${src ? `<img ${i === 0 ? 'id="main-shot" ' : ""}src="${esc(src)}" alt="${esc(p.name)}" loading="lazy" />` : photo(p)}</figure>`)
      .join("");
    const quoteOnly = !hasPrice(p);
    const out = p.stock === 0;
    const colorOpts = p.options && !quoteOnly ? `
      <fieldset class="option-group">
        <legend>${twoTone(p) ? "Lid &amp; base" : "Color"}: <span id="color-name">${esc(colorsFor(p)[0].label)}</span></legend>
        <div class="swatches">
          ${colorsFor(p).map((c, i) => `
            <label class="swatch${c.madeToOrder ? " mto" : ""}" title="${esc(c.label)}${c.madeToOrder ? " (made to order)" : ""}">
              <input type="radio" name="color" value="${esc(c.id)}" ${i === 0 ? "checked" : ""} aria-label="${esc(c.label)}${c.madeToOrder ? " (made to order)" : ""}" />
              <span style="background:${esc(c.hex)}"></span>
            </label>`).join("")}
          ${canMix(p) ? `
            <label class="swatch mix" title="Mix &amp; match">
              <input type="radio" name="color" value="mix" aria-label="Mix and match colors" />
              <span></span>
            </label>` : ""}
        </div>
        ${canMix(p) ? `
        <div class="mix-panel" id="mix-panel" hidden>
          <p class="small">Split your pack across colors. <strong id="mix-left"></strong></p>
          <div class="mix-grid">
            ${colorsFor(p).map((c) => `
              <label class="mix-row${c.madeToOrder ? " mto" : ""}">
                <i style="background:${esc(c.hex)}"></i>
                <span>${esc(c.label)}${c.madeToOrder ? ' <em>made to order</em>' : ""}</span>
                <input type="number" min="0" step="1" value="0" inputmode="numeric" data-mix="${esc(c.id)}" aria-label="${esc(c.label)} count" />
              </label>`).join("")}
          </div>
        </div>` : ""}
      </fieldset>
      ${twoTone(p) ? `<fieldset class="option-group">
        <legend>${esc(accentParts(p))}: <span id="accent-name">${esc(colorsFor(p)[0].label)}</span></legend>
        <div class="swatches">
          ${colorsFor(p).map((c, i) => `
            <label class="swatch" title="${esc(c.label)}">
              <input type="radio" name="accent" value="${esc(c.id)}" ${i === 0 ? "checked" : ""} aria-label="${esc(accentParts(p))}: ${esc(c.label)}" />
              <span style="background:${esc(c.hex)}"></span>
            </label>`).join("")}
        </div>
      </fieldset>` : ""}
      ${S.materials.length ? `<fieldset class="option-group">
        <legend>Material</legend>
        <div class="pills">
          ${S.materials.map((m, i) => `
            <label class="pill">
              <input type="radio" name="material" value="${esc(m.id)}" ${i === 0 ? "checked" : ""} />
              <span>${esc(m.label)}${m.extra ? ` (+${money(m.extra)})` : ""}</span>
            </label>`).join("")}
        </div>
      </fieldset>` : ""}` : "";
    const packOpts = hasPacks(p) && !quoteOnly ? `
      <fieldset class="option-group">
        <legend>Pack size</legend>
        <div class="pills">
          ${p.packs.map((k, i) => `
            <label class="pill">
              <input type="radio" name="pack" value="${esc(k.id)}" ${i === 0 ? "checked" : ""} />
              <span>${esc(k.label)} · ${money(k.price)}</span>
            </label>`).join("")}
        </div>
      </fieldset>` : "";
    const clipPicker = (k, title) => `
      <fieldset class="option-group">
        <legend>${title}: <span id="${k}-name">${esc(clipColor(p, p.clipDefaults[k]).label)}</span></legend>
        <div class="swatches">
          ${p.clipColors.map((c) => `
            <label class="swatch" title="${esc(c.label)}">
              <input type="radio" name="${k}" value="${esc(c.id)}" ${c.id === p.clipDefaults[k] ? "checked" : ""} aria-label="${title}: ${esc(c.label)}" />
              <span style="background:${esc(c.hex)}"></span>
            </label>`).join("")}
        </div>
      </fieldset>`;
    const clipOpts = p.clipColors && !quoteOnly ? `
      ${clipPicker("clip", "Clip color")}
      ${clipPicker("text", "Text color")}
      <div class="clip-preview"><span id="clip-preview"></span><span class="small" id="clip-note"></span></div>` : "";
    const nameOpts = p.nameOnLabel && !quoteOnly ? `
      <fieldset class="option-group">
        <legend id="names-legend">Name on label</legend>
        <label class="same-name" id="same-name-row" hidden><input type="checkbox" id="same-name" /> <span>Same name on every clip</span></label>
        <div class="name-grid" id="name-grid"></div>
        <p class="small">Up to ${p.nameOnLabel.max} characters each. We print it exactly as you type it.</p>
      </fieldset>` : "";
    const buySection = quoteOnly
      ? `<a class="btn" href="#/custom?item=${encodeURIComponent(p.name)}">Request a quote</a>
         <p class="note">Every case is built to order. Send us your logo, colors and insert needs and we'll reply with a quote.</p>`
      : out
        ? `<p class="note">This one is sold out. <a href="#/custom?item=${encodeURIComponent(p.name)}">Ask about a custom print</a>.</p>`
        : `<form id="buy">
            ${packOpts}
            ${colorOpts}
            ${clipOpts}
            ${nameOpts}
            <div class="buy-row">
              <div class="qty" aria-label="Quantity">
                <button type="button" data-q="-1" aria-label="Decrease">−</button>
                <input type="number" id="qty" value="1" min="1" max="${p.stock ?? 99}" aria-label="Quantity" />
                <button type="button" data-q="1" aria-label="Increase">+</button>
              </div>
              <button class="btn" type="submit">Add to cart</button>
            </div>
          </form>`;
    return `
      <nav class="crumbs"><a href="#/shop">Shop</a> / ${esc(p.name)}</nav>
      <div class="product">
        <div class="gallery">${gallery}</div>
        <div>
          <p class="cat muted">${esc(p.category)}</p>
          <h1>${esc(p.name)}</h1>
          <div class="price" id="price">${esc(hasPacks(p) && hasPrice(p) ? money(p.packs[0].price) : priceText(p))}</div>
          <p>${esc(p.description)}</p>
          <div class="meta">
            ${p.printTime ? `<span>Print time: ${esc(p.printTime)}</span>` : ""}
            <span id="ship-status">${esc(shipStatus(p, p.options && !quoteOnly ? colorsFor(p)[0].id : ""))}</span>
          </div>
          ${buySection}
        </div>
      </div>`;
  };

  views.cart = () => {
    if (!cart.length) return `
      <h1 class="page-title">Your cart</h1>
      <p class="empty">Your cart is empty. <a href="#/shop">Browse the cases</a> or <a href="#/custom">request a quote</a>.</p>`;
    const sub = cartSubtotal();
    const ship = shippingFor(sub);
    const remaining = Math.max(0, S.shipping.freeOver - sub);
    const pct = Math.min(100, (sub / S.shipping.freeOver) * 100);
    const items = cart.map((l, i) => {
      const p = byId(l.id);
      if (!p) return "";
      const c = l.color ? colorById(l.color) : null;
      const m = l.material && p.options ? matById(l.material) : null;
      const max = p.stock ?? 99;
      return `
        <div class="cart-item">
          <div class="thumb">${l.color === "mix" && p.mixImage ? `<img src="${esc(p.mixImage)}" alt="${esc(p.name + " mixed colors")}" loading="lazy" />` : c && c.image ? `<img src="${esc(c.image)}" alt="${esc(p.name + " " + c.label)}" loading="lazy" />` : photo(p)}</div>
          <div>
            <strong>${esc(p.name)}</strong>
            <div class="opts">${[packById(p, l.pack)?.label, lineColorLabel(l), m && m.label, clipText(l), namesText(l)].filter(Boolean).map(esc).join(" · ") || "Standard"}</div>
          </div>
          <div class="right">
            <div class="price">${money(unitPrice(l) * l.qty)}</div>
            <div class="qty sm">
              <button type="button" data-cart="${i}" data-d="-1" aria-label="Decrease">−</button>
              <span style="min-width:24px;text-align:center">${l.qty}</span>
              <button type="button" data-cart="${i}" data-d="1" aria-label="Increase" ${l.qty >= max ? "disabled" : ""}>+</button>
            </div>
            <button class="link-btn" type="button" data-remove="${i}">Remove</button>
          </div>
        </div>`;
    }).join("");
    return `
      <h1 class="page-title">Your cart</h1>
      <div class="cart-layout">
        <div>${items}</div>
        <aside class="summary">
          <h3>Order summary</h3>
          <div class="mini-item"><span>Subtotal</span><span>${money(sub)}</span></div>
          <div class="progress" aria-hidden="true"><div style="width:${pct}%"></div></div>
          <p class="small">${remaining > 0 ? `Add ${money(remaining)} more for free shipping.` : "You've unlocked free shipping!"}</p>
          <div class="mini-item"><span>Shipping</span><span>${ship === 0 ? "Free" : money(ship)}</span></div>
          <div class="mini-item total"><span>Total</span><span>${money(sub + ship)}</span></div>
          <a class="btn block" href="#/checkout">Checkout</a>
          <p class="small" style="margin-top:12px">Every box is made to order. You'll get an invoice after you send the order.</p>
        </aside>
      </div>`;
  };

  views.checkout = () => {
    if (!cart.length) { location.hash = "#/cart"; return ""; }
    const sub = cartSubtotal();
    const ship = shippingFor(sub);
    return `
      <h1 class="page-title">Checkout</h1>
      <div class="cart-layout">
        <form class="card-panel" id="checkout-form" novalidate>
          <h3>Contact & shipping</h3>
          <div class="grid-2" style="margin-top:16px">
            <div class="field"><label for="f-name">Full name</label><input id="f-name" name="name" autocomplete="name" required /></div>
            <div class="field"><label for="f-email">Email</label><input id="f-email" name="email" type="email" autocomplete="email" required /></div>
          </div>
          <div class="field"><label for="f-addr">Street address</label><input id="f-addr" name="address" autocomplete="street-address" required /></div>
          <div class="field"><label for="f-city">City</label><input id="f-city" name="city" autocomplete="address-level2" required /></div>
          <div class="grid-2">
            <div class="field"><label for="f-state">State</label><input id="f-state" name="state" autocomplete="address-level1" required /></div>
            <div class="field"><label for="f-zip">Postcode / ZIP</label><input id="f-zip" name="zip" autocomplete="postal-code" required /></div>
          </div>
          <div class="field"><label for="f-notes">Notes for us (optional)</label><textarea id="f-notes" name="notes" rows="3"></textarea></div>
          <div class="field" style="display:none"><label for="f-hp">Leave blank</label><input id="f-hp" name="_gotcha" tabindex="-1" autocomplete="off" /></div>
          <p class="small">Submitting sends us your order. We'll confirm the details and email you an invoice. Your order starts printing once payment is received.</p>
          <button class="btn block" type="submit" id="place" style="margin-top:12px">Send order</button>
        </form>
        <aside class="summary">
          <h3>Your order</h3>
          ${cart.map((l) => { const p = byId(l.id); return p ? `<div class="mini-item"><span>${esc(p.name)}${hasPacks(p) ? ` (${esc(packById(p, l.pack).label)})` : ""} × ${l.qty}${l.names || l.accent ? `<br><small class="muted">${esc([l.accent ? lineColorLabel(l) : "", clipText(l), namesText(l)].filter(Boolean).join(" · "))}</small>` : ""}</span><span>${money(unitPrice(l) * l.qty)}</span></div>` : ""; }).join("")}
          <div class="mini-item"><span>Shipping</span><span>${ship === 0 ? "Free" : money(ship)}</span></div>
          <div class="mini-item total"><span>Total</span><span>${money(sub + ship)}</span></div>
        </aside>
      </div>`;
  };

  views.success = () => `
    <section class="success">
      <div class="check">✓</div>
      <h1>Thanks, order received!</h1>
      <p class="muted">We'll check your details and email you to confirm before printing starts.</p>
      <a class="btn" href="#/shop">Keep browsing</a>
    </section>`;

  views.custom = (params) => {
    const item = params.get("item") || "";
    const types = ["Custom case", "Vial caps", "Replacement part", "Something else"];
    const presetType = item.toLowerCase().includes("cap") ? "Vial caps" : "Custom case";
    const presetDesc = item ? `I'm interested in: ${item}\n\n` : "";
    return `
    <h1 class="page-title">Start an order</h1>
    <div class="cart-layout">
      <form class="card-panel" id="custom-form" novalidate>
        <div class="grid-2">
          <div class="field"><label for="c-name">Name</label><input id="c-name" name="name" autocomplete="name" required /></div>
          <div class="field"><label for="c-email">Email</label><input id="c-email" name="email" type="email" autocomplete="email" required /></div>
        </div>
        <div class="field"><label for="c-type">What do you need?</label>
          <select id="c-type" name="type">${types.map((t) => `<option ${t === presetType ? "selected" : ""}>${esc(t)}</option>`).join("")}</select>
        </div>
        <div class="field"><label for="c-desc">Describe it</label><textarea id="c-desc" name="description" rows="6" required placeholder="Vial sizes (3 mL / 10 mL / pens / syringes), insert layout, lid logo or art, latch colors, quantity…">${esc(presetDesc)}</textarea></div>
        <div class="field"><label for="c-link">Link to a model or reference (optional)</label><input id="c-link" name="link" type="url" placeholder="https://" /></div>
        <div class="field" style="display:none"><label for="c-hp">Leave blank</label><input id="c-hp" name="_gotcha" tabindex="-1" autocomplete="off" /></div>
        <button class="btn" type="submit" id="custom-send">Send request</button>
      </form>
      <aside class="summary">
        <h3>How it works</h3>
        <p class="small">1. Send us your vial sizes, insert layout, logo or art, and colors.<br>2. We reply with a quote and timeline.<br>3. Once you approve and pay, we print and ship.</p>
        <p class="small">Got a photo of the case you want to match or replace? Attach a link to it above.</p>
      </aside>
    </div>`;
  };

  views.about = () => `
    <h1 class="page-title">About & FAQ</h1>
    <div class="prose">
      <p>${esc(S.name)} designs and prints custom 3D-printed vial storage: standard solid boxes, custom-art cases, and vial caps. Each order is built to spec: lid art, insert layout and latch colors are set with you before printing starts.</p>
      <details><summary>How much does a box cost?</summary><p class="muted">Standard solid boxes with no lid artwork are priced by insert size, from $5 for a 1-vial box to $40 for a 100-vial box. Custom lid art, logos and brands are quoted separately.</p></details>
      <details><summary>How long does an order take?</summary><p class="muted">We'll give you a timeline with your quote. It depends on the number of pieces and the design.</p></details>
      <details><summary>Can you put my logo or brand on the lid?</summary><p class="muted">Yes. Send us the logo file and the colors you want and we'll quote the lid art before printing.</p></details>
      <details><summary>Can you size the insert to my vials or pens?</summary><p class="muted">Yes. Tell us the vial sizes (3 mL, 10 mL, BAC water bottles) or the pens and syringes you carry and we'll design the insert to fit.</p></details>
      <details><summary>What does shipping cost?</summary><p class="muted">${money(S.shipping.flatRate)} flat rate, or free on orders over ${money(S.shipping.freeOver)}.</p></details>
      <details><summary>What if something arrives damaged?</summary><p class="muted">Email us with a photo as soon as it arrives and we'll sort out a reprint or refund.</p></details>
      <details><summary>How do I get in touch?</summary><p class="muted">Email <a href="mailto:${esc(S.email)}">${esc(S.email)}</a>${S.social && S.social.tiktok ? `, DM <a href="${esc(S.social.tiktok.url)}" target="_blank" rel="noopener">${esc(S.social.tiktok.label)}</a> on TikTok` : ""}${S.social && S.social.telegram ? `, or message <a href="${esc(S.social.telegram.url)}" target="_blank" rel="noopener">${esc(S.social.telegram.label)}</a> on Telegram` : ""}.</p></details>
    </div>`;

  views.portfolio = () => {
    const items = P.filter(isPortfolio);
    return `
      <section class="portfolio-intro">
        <p class="page-kicker">Portfolio</p>
        <h1 class="page-title">Custom prints</h1>
        <p class="muted">Lid art, logos and brand designs we've printed for customers. Every piece is built to spec, with your logo, colors and insert layout. Tap a photo to see it full screen, or tap the name to request a quote.</p>
        <a class="btn" href="#/custom">Start a custom order</a>
      </section>
      <div class="grid">${items.map((p) => productCard(p, "Request Your Own Custom")).join("")}</div>`;
  };

  views.notFound = () => `
    <section class="empty"><h1>Page not found</h1><p><a href="#/">Back to the home page</a></p></section>`;

  // ---------- Router ----------
  function route() {
    const hash = decodeURI(location.hash.replace(/^#/, "")) || "/";
    const [path, query = ""] = hash.split("?");
    const params = new URLSearchParams(query);
    const parts = path.split("/").filter(Boolean);
    let html, name = parts[0] || "home";
    if (name === "product") html = views.product(parts[1]);
    else if (views[name]) html = views[name](params);
    else html = views.notFound();
    main.innerHTML = html;
    main.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: "instant" });
    document.querySelectorAll(".nav a").forEach((a) => {
      const target = a.getAttribute("href");
      const active = target === "#/" + (name === "home" ? "" : name) || (name === "product" && target === "#/shop");
      a.classList.toggle("active", active);
    });
    bind(name, params);
  }

  const isVideo = (src) => /\.(mp4|webm|mov)$/i.test(src);

  // Full-size photo and video overlay. Swipe left/right (or use the arrows / arrow keys) to see the
  // case's other photos. Tap outside the photo, the × button, or press Esc to close.
  function openLightbox(srcs, start, alt, link) {
    let i = start || 0;
    const many = srcs.length > 1;
    const box = document.createElement("div");
    box.className = "lightbox";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");
    box.innerHTML = `<button class="lightbox-close" aria-label="Close photo">×</button>
      <img alt="${esc(alt)}" draggable="false" />
      <video muted loop playsinline controls hidden aria-label="${esc(alt)} video"></video>
      ${many ? `<button class="lightbox-nav prev" aria-label="Previous photo">‹</button>
      <button class="lightbox-nav next" aria-label="Next photo">›</button>
      <div class="lightbox-dots">${srcs.map(() => "<span></span>").join("")}</div>` : ""}
      ${link ? `<a class="btn lightbox-link" href="${esc(link.href)}">View ${esc(link.name)}</a>` : ""}`;
    const img = box.querySelector("img");
    // Tell the CSS each photo's shape so it can fill the screen whatever the file's pixel size
    img.addEventListener("load", () => box.style.setProperty("--ratio", img.naturalWidth / img.naturalHeight));
    const vid = box.querySelector("video");
    vid.muted = true;
    vid.addEventListener("loadedmetadata", () => box.style.setProperty("--ratio", vid.videoWidth / vid.videoHeight));
    const linkBtn = box.querySelector(".lightbox-link");
    const dots = box.querySelectorAll(".lightbox-dots span");
    const show = (n) => {
      i = (n + srcs.length) % srcs.length;
      const isVid = isVideo(srcs[i]);
      img.hidden = isVid;
      vid.hidden = !isVid;
      if (linkBtn) linkBtn.hidden = isVid; // keeps the video controls clear
      if (isVid) {
        vid.src = srcs[i];
        vid.play().catch(() => {}); // if the browser blocks autoplay, the play button is there
      } else {
        vid.pause();
        img.src = srcs[i];
        if (img.complete && img.naturalWidth) box.style.setProperty("--ratio", img.naturalWidth / img.naturalHeight);
      }
      dots.forEach((d, k) => d.classList.toggle("on", k === i));
      // Preload the neighbours so swiping feels instant
      if (many) [i + 1, i - 1].forEach((k) => {
        const next = srcs[(k + srcs.length) % srcs.length];
        if (!isVideo(next)) new Image().src = next;
      });
    };
    const onKey = (e) => {
      if (e.key === "Escape") close();
      else if (many && e.key === "ArrowRight") show(i + 1);
      else if (many && e.key === "ArrowLeft") show(i - 1);
    };
    const close = () => { vid.pause(); box.remove(); document.removeEventListener("keydown", onKey); window.removeEventListener("hashchange", close); document.body.style.overflow = ""; };
    box.addEventListener("click", (e) => {
      if (e.target.closest(".lightbox-nav")) { show(i + (e.target.closest(".next") ? 1 : -1)); return; }
      if (e.target !== img && e.target !== vid) close();
    });
    // Swipe: a mostly-sideways drag of 40px or more changes the photo
    let x0 = null, y0 = 0;
    box.addEventListener("touchstart", (e) => { if (e.touches.length === 1) { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; } }, { passive: true });
    box.addEventListener("touchend", (e) => {
      if (x0 === null || !many) return;
      const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
      x0 = null;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) { e.preventDefault(); show(i + (dx < 0 ? 1 : -1)); }
    });
    document.addEventListener("keydown", onKey);
    window.addEventListener("hashchange", close);
    document.body.style.overflow = "hidden";
    document.body.appendChild(box);
    show(i);
    box.querySelector(".lightbox-close").focus();
  }

  // Clicking any product photo or video, on any page, opens it full screen. Tapping a card's name or
  // price still goes to the product page, and so does the "View" button under a photo opened from a card.
  function openFrom(el) {
    const src = el.getAttribute("src");
    const card = el.closest("a.card");
    const p = (card && byId(card.getAttribute("href").split("/").pop())) || P.find((x) => x.video === src || (x.images || []).includes(src));
    const all = p ? [p.video, ...(p.images || [])].filter(Boolean) : [];
    const srcs = all.includes(src) ? all : [src];
    openLightbox(srcs, srcs.indexOf(src), p ? p.name : el.alt || "", card ? { href: card.getAttribute("href"), name: p ? p.name : "product" } : null);
  }
  main.addEventListener("click", (e) => {
    const el = e.target.closest(".card-img img, .shot img, .shot video, .thumb img");
    if (!el) return;
    e.preventDefault();
    openFrom(el);
  });
  main.addEventListener("keydown", (e) => {
    if ((e.key !== "Enter" && e.key !== " ") || !e.target.matches(".shot video")) return;
    e.preventDefault();
    openFrom(e.target);
  });

  // ---------- Event binding per view ----------
  function bind(name, params) {
    if (name === "shop") {
      const search = $("#search");
      const sort = $("#sort");
      const go = () => {
        const cat = params.get("cat") || "All";
        const q = search.value.trim();
        location.hash = `#/shop?cat=${encodeURIComponent(cat)}&sort=${sort.value}${q ? "&q=" + encodeURIComponent(q) : ""}`;
      };
      let t;
      search.addEventListener("input", () => { clearTimeout(t); t = setTimeout(go, 300); });
      sort.addEventListener("change", go);
    }

    if (name === "product") {
      const id = location.hash.split("?")[0].split("/")[2];
      const p = byId(id);
      const form = $("#buy");
      if (!form || !p) return;
      const qty = $("#qty");
      const price = $("#price");
      const readMix = () => {
        const mix = {};
        let sum = 0;
        form.querySelectorAll("[data-mix]").forEach((i) => {
          const n = Math.max(0, parseInt(i.value, 10) || 0);
          if (n) { mix[i.dataset.mix] = n; sum += n; }
        });
        return { mix, sum };
      };
      // One name box per clip in the pack, or a single box when "same name" is ticked. Typed names survive switching.
      const typed = [];
      const nameCount = () => packCount(p, form.pack?.value) || 1;
      const drawNames = () => {
        const grid = $("#name-grid");
        if (!grid) return;
        const total = nameCount();
        const boxes = total > 1 && !$("#same-name").checked ? total : 1;
        $("#same-name-row").hidden = total === 1;
        $("#names-legend").textContent = total > 1 ? "Names on labels" : "Name on label";
        if (grid.children.length === boxes) return;
        grid.innerHTML = Array.from({ length: boxes }, (_, i) =>
          `<input type="text" data-name="${i}" maxlength="${p.nameOnLabel.max}" value="${esc(typed[i])}" placeholder="${boxes > 1 ? `Clip ${i + 1}` : "e.g. BPC-157"}" aria-label="${boxes > 1 ? `Name on clip ${i + 1}` : "Name on label"}" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" />`).join("");
      };
      // Little sample clip in the picked colors, showing the first name typed so far
      const drawClip = () => {
        const box = $("#clip-preview");
        if (!box) return;
        const clip = clipColor(p, form.clip.value), text = clipColor(p, form.text.value);
        // The color used for one can't be picked for the other, or the name wouldn't show when printed
        const block = (k, id, why) => form.querySelectorAll(`[name="${k}"]`).forEach((r) => {
          r.disabled = r.value === id;
          r.parentElement.title = clipColor(p, r.value).label + (r.disabled ? ` (${why})` : "");
        });
        block("clip", text.id, "already your text color");
        block("text", clip.id, "already your clip color");
        $("#clip-name").textContent = clip.label;
        $("#text-name").textContent = text.label;
        box.textContent = (typed.find((n) => n && n.trim()) || "BPC-157").trim();
        box.style.background = clip.hex;
        box.style.color = text.hex;
        $("#clip-note").textContent = "Color preview. Clip and text can't be the same color.";
      };
      drawNames();
      drawClip();
      // The second color matches the box until the customer picks their own.
      let accentPicked = false;
      const refresh = (e) => {
        if (form.accent) {
          if (e?.target?.name === "accent") accentPicked = true;
          if (!accentPicked) form.accent.value = form.color.value;
          $("#accent-name").textContent = colorById(form.accent.value).label;
        }
        form.querySelectorAll("[data-name]").forEach((i) => { typed[i.dataset.name] = i.value; });
        drawNames();
        drawClip();
        const mat = form.material?.value;
        const extra = p.options && mat ? matById(mat)?.extra || 0 : 0;
        const cn = $("#color-name");
        const isMix = form.color && form.color.value === "mix";
        if (cn && form.color) cn.textContent = isMix ? "Mix & match" : lineColorLabel({ color: form.color.value });
        const mixPanel = $("#mix-panel");
        if (mixPanel) {
          mixPanel.hidden = !isMix;
          const total = packCount(p, form.pack?.value);
          const used = readMix().sum;
          const left = $("#mix-left");
          left.textContent = used === total ? `All ${total} assigned ✓` : used < total ? `${total - used} of ${total} left to assign` : `${used - total} too many (pack holds ${total})`;
          left.className = used === total ? "ok" : "";
        }
        const st = $("#ship-status");
        if (st && form.color) st.textContent = shipStatus(p, form.color.value, readMix().mix);
        const shot = $("#main-shot"), ci = form.color && (form.color.value === "mix" ? p.mixImage : colorById(form.color.value)?.image);
        if (shot && ci) shot.src = ci;
        price.textContent = hasPacks(p) ? money(packById(p, form.pack?.value).price) : money(p.price + extra);
      };
      form.addEventListener("change", refresh);
      form.addEventListener("input", refresh);
      form.querySelectorAll("[data-q]").forEach((b) => b.addEventListener("click", () => {
        const max = p.stock ?? 99;
        qty.value = Math.min(max, Math.max(1, (parseInt(qty.value) || 1) + Number(b.dataset.q)));
      }));
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        const isMix = form.color && form.color.value === "mix";
        if (isMix) {
          const total = packCount(p, form.pack?.value);
          if (readMix().sum !== total) {
            toast(`Assign exactly ${total} caps across your colors`);
            $("#mix-panel").querySelector("input")?.focus();
            return;
          }
        }
        if (p.clipColors && form.clip.value === form.text.value) {
          toast("Pick two different colors for the clip and the text");
          form.querySelector('[name="text"]:checked').focus();
          return;
        }
        let names;
        if (p.nameOnLabel) {
          const boxes = [...form.querySelectorAll("[data-name]")];
          boxes.forEach((i) => i.setAttribute("aria-invalid", i.value.trim() ? "false" : "true"));
          const blank = boxes.find((i) => !i.value.trim());
          if (blank) {
            toast(boxes.length > 1 ? "Enter a name for every clip" : "Enter the name for your label");
            blank.focus();
            return;
          }
          names = boxes.map((i) => i.value.trim());
          if (names.length === 1) names = Array(nameCount()).fill(names[0]);
        }
        addToCart({
          id: p.id,
          names,
          clip: p.clipColors ? form.clip.value : undefined,
          text: p.clipColors ? form.text.value : undefined,
          accent: form.accent ? form.accent.value : undefined,
          mix: isMix ? readMix().mix : undefined,
          color: p.options && form.color ? form.color.value : "",
          material: p.options && form.material ? form.material.value : "",
          pack: hasPacks(p) && form.pack ? form.pack.value : "",
          qty: Math.max(1, parseInt(qty.value) || 1),
        });
      });
    }

    if (name === "cart") {
      main.querySelectorAll("[data-cart]").forEach((b) => b.addEventListener("click", () => {
        const line = cart[Number(b.dataset.cart)];
        const max = byId(line.id).stock ?? 99;
        line.qty = Math.min(max, Math.max(1, line.qty + Number(b.dataset.d)));
        saveCart(cart);
        route();
      }));
      main.querySelectorAll("[data-remove]").forEach((b) => b.addEventListener("click", () => {
        cart.splice(Number(b.dataset.remove), 1);
        saveCart(cart);
        route();
      }));
    }

    if (name === "checkout") {
      const form = $("#checkout-form");
      if (form) form.addEventListener("submit", (e) => {
        e.preventDefault();
        if (!validate(form)) return;
        const data = Object.fromEntries(new FormData(form));
        if (data._gotcha) return; // honeypot: a bot filled the hidden field
        const sub = cartSubtotal();
        const order = {
          customer: { name: data.name, email: data.email, address: data.address, city: data.city, state: data.state, zip: data.zip, notes: data.notes },
          items: cart.map((l) => {
            const p = byId(l.id);
            return { product: p.name + (hasPacks(p) ? ` (${packById(p, l.pack).label})` : ""), color: clipText(l) || lineColorLabel(l), names: namesText(l), material: matById(l.material)?.label || "", qty: l.qty, unitPrice: unitPrice(l) };
          }),
          subtotal: sub,
          shipping: shippingFor(sub),
        };
        order.total = order.subtotal + order.shipping;
        const text = [
          `New order from ${data.name} <${data.email}>`,
          `Address: ${data.address}, ${data.city}, ${data.state} ${data.zip}`,
          "",
          ...order.items.map((i) => `- ${i.product} ${i.color ? "/ " + i.color : ""} ${i.material ? "/ " + i.material : ""} x${i.qty} @ ${money(i.unitPrice)}${i.names ? `\n    ${i.names}` : ""}`),
          "",
          `Subtotal: ${money(order.subtotal)}`,
          `Shipping: ${order.shipping === 0 ? "Free" : money(order.shipping)}`,
          `Total: ${money(order.total)}`,
          data.notes ? `\nNotes: ${data.notes}` : "",
        ].join("\n");
        send(`New order from ${data.name}`, order, () => {
          cart = [];
          saveCart(cart);
          location.hash = "#/success";
        }, text);
      });
    }

    if (name === "custom") {
      const form = $("#custom-form");
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        if (!validate(form)) return;
        const data = Object.fromEntries(new FormData(form));
        if (data._gotcha) return;
        const text = [
          `Name: ${data.name}`,
          `Email: ${data.email}`,
          `Type: ${data.type}`,
          data.link ? `Reference: ${data.link}` : "",
          "",
          data.description,
        ].filter((l) => l !== "").join("\n");
        send(`Custom request from ${data.name}`, data, () => {
          form.reset();
          toast("Thanks! We'll reply within 2 working days.");
        }, text);
      });
    }
  }

  function validate(form) {
    let ok = true;
    form.querySelectorAll("[required]").forEach((el) => {
      const bad = !el.value.trim() || (el.type === "email" && !/^\S+@\S+\.\S+$/.test(el.value));
      el.setAttribute("aria-invalid", bad ? "true" : "false");
      if (bad && ok) el.focus();
      if (bad) ok = false;
    });
    if (!ok) toast("Please fill in the highlighted fields.");
    return ok;
  }

  // Sends to a form service if configured, otherwise opens the customer's email app with a plain-text body.
  async function send(subject, data, onDone, text) {
    const btn = main.querySelector("button[type=submit]");
    const label = btn ? btn.textContent : "";
    if (btn) { btn.disabled = true; btn.textContent = "Sending…"; }
    const reset = () => { if (btn) { btn.disabled = false; btn.textContent = label; } };
    if (S.formEndpoint) {
      try {
        const res = await fetch(S.formEndpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({ _subject: subject, email: data.email || data.customer?.email, message: text }),
        });
        if (!res.ok) throw new Error(res.status);
        onDone();
      } catch {
        toast("Something went wrong sending that. Please try again.");
        reset();
      }
    } else {
      const body = encodeURIComponent(text || JSON.stringify(data, null, 2));
      window.location.href = `mailto:${S.email}?subject=${encodeURIComponent(subject)}&body=${body}`;
      if (btn) reset();
      onDone();
    }
  }

  window.addEventListener("hashchange", route);
  updateCartCount();
  route();
})();
