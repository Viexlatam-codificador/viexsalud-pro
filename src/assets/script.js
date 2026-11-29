(() => {
  "use strict";

  const WHATSAPP_NUMBER = "56948627767";

  /* ---- Conversion tracking (GA4 + Meta Pixel + GTM dataLayer) ----
     Fires a GA4 event and a Meta Pixel event together, and also pushes a
     plain {event: gaName, ...} object to the GTM dataLayer so a Custom
     Event trigger in Google Tag Manager can fire a Google Ads conversion
     tag on the same action, without needing another code change here.
     Safe to call even if analytics.js hasn't finished loading yet. */
  function trackConversion(gaName, gaParams, metaName, metaParams) {
    try {
      if (typeof gtag === "function") gtag("event", gaName, gaParams || {});
      if (typeof fbq === "function") fbq("track", metaName, metaParams || {});
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push(Object.assign({ event: gaName }, gaParams || {}));
    } catch (err) {
      /* Never let analytics break the page. */
    }
  }

  /* Any click on a WhatsApp link anywhere on the site (header, hero, floating
     button, footer, social card, etc.) counts as a contact conversion. */
  document.addEventListener("click", (e) => {
    const link = e.target.closest('a[href*="wa.me"]');
    if (!link) return;
    trackConversion(
      "whatsapp_click",
      { link_text: (link.textContent || "").trim().slice(0, 60) || "whatsapp" },
      "Contact",
      {}
    );
  });

  /* Mobile nav toggle */
  const navToggle = document.querySelector(".nav-toggle");
  const navLinks = document.querySelector(".nav-links");
  if (navToggle && navLinks) {
    navToggle.addEventListener("click", () => {
      const isOpen = navLinks.classList.toggle("open");
      navToggle.setAttribute("aria-expanded", String(isOpen));
      navToggle.setAttribute("aria-label", isOpen ? "Cerrar menú" : "Abrir menú");
      if (window.Tawk_API) {
        const action = isOpen || window.matchMedia('(max-width: 900px)').matches ? "hideWidget" : "showWidget";
        if (typeof window.Tawk_API[action] === "function") window.Tawk_API[action]();
      }
    });
    navLinks.querySelectorAll("a").forEach((a) =>
      a.addEventListener("click", () => {
        navLinks.classList.remove("open");
        navToggle.setAttribute("aria-expanded", "false");
        navToggle.setAttribute("aria-label", "Abrir menú");
        if (!window.matchMedia('(max-width: 900px)').matches && typeof window.Tawk_API?.showWidget === "function") window.Tawk_API.showWidget();
      })
    );
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && navLinks.classList.contains("open")) navToggle.click();
    });
  }

  /* Single-step quote form -> guarda el lead en la planilla (api/aviso) y abre un WhatsApp prellenado */
  const form = document.getElementById("quote-form");
  if (form) {
    const cargasEdadesField = document.getElementById("campo-cargas-edades");
    const cargasEdadesInput = document.getElementById("cargas-edades");
    if (cargasEdadesField && cargasEdadesInput) {
      form.querySelectorAll('input[name="cargas"]').forEach((radio) =>
        radio.addEventListener("change", () => {
          const show = radio.value === "si" && radio.checked;
          if (show) {
            cargasEdadesField.style.display = "";
            cargasEdadesInput.setAttribute("required", "");
          } else if (document.querySelector('input[name="cargas"]:checked')?.value !== "si") {
            cargasEdadesField.style.display = "none";
            cargasEdadesInput.removeAttribute("required");
            cargasEdadesInput.value = "";
          }
        })
      );
    }

    function validateForm() {
      const fields = form.querySelectorAll("[required]");
      for (const f of fields) {
        if (f.name === "telefono") f.setCustomValidity(/^(?:\+?56)?9\d{8}$/.test(f.value.replace(/[\s()-]/g, "")) ? "" : "Ingresa un celular chileno válido, por ejemplo +56 9 1234 5678.");
        if (f.type === "radio") {
          const group = form.querySelectorAll(`[name="${f.name}"]`);
          if (![...group].some((r) => r.checked)) {
            f.reportValidity();
            return false;
          }
        } else if (!f.checkValidity() || (f.type !== "checkbox" && !f.value.trim())) {
          f.reportValidity();
          f.focus();
          return false;
        }
      }
      return true;
    }

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      if (!validateForm()) return;

      const data = new FormData(form);
      const nombre = (data.get("nombre") || "").toString().trim();
      const telefono = (data.get("telefono") || "").toString().trim();
      const edad = (data.get("edad") || "").toString().trim();
      const sexo = (data.get("sexo") || "").toString().trim();
      const region = (data.get("region") || "").toString().trim();
      const cargas = (data.get("cargas") || "").toString().trim();
      const cargasEdades = cargas === "si" ? (data.get("cargasEdades") || "").toString().trim() : "";

      const lines = [
        "Hola, quiero una evaluación gratuita de mi plan de Isapre.",
        `Nombre: ${nombre}`,
        `Teléfono: ${telefono}`,
        `Edad: ${edad}`,
        sexo ? `Sexo: ${sexo}` : "",
        `Región: ${region}`,
        `Cargas familiares: ${cargas === "si" ? "Sí" : "Solo yo"}`,
        cargasEdades ? `Edad de las cargas: ${cargasEdades}` : "",
      ].filter(Boolean);

      const message = encodeURIComponent(lines.join("\n"));

      trackConversion(
        "quote_whatsapp_open",
        { form_id: "quote-form" },
        "Contact",
        { content_name: "Cotización Isapre" }
      );


      /* Guarda el lead en la planilla de Drive y avisa (api/aviso.js), aunque la persona no envíe el WhatsApp. */
      try {
        fetch("/api/aviso", {
          method: "POST", headers: { "Content-Type": "application/json" }, keepalive: true,
          body: JSON.stringify({ origen: "Formulario portada", nombre, telefono, datos: [
            ["Edad", edad], ["Sexo", sexo], ["Región", region], ["Cargas", cargas === "si" ? `Sí (${cargasEdades})` : "Solo yo"]] }),
        }).catch(() => {});
      } catch (err) { /* nunca romper el formulario */ }

      window.open(`https://wa.me/${WHATSAPP_NUMBER}?text=${message}`, "_blank", "noopener");
    });
  }

  /* Reveal-on-scroll (progressive enhancement, respects reduced motion) */
  const contactForm = document.getElementById("contact-form");
  if (contactForm) contactForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!contactForm.reportValidity()) return;
    const data = new FormData(contactForm);
    const name = String(data.get("nombre") || "").trim();
    if (name.length < 2) {
      document.getElementById("contact-status").textContent = "Ingresa tu nombre, con al menos dos letras.";
      document.getElementById("contact-name").focus();
      return;
    }
    const email = String(data.get("email") || "").trim();
    const motivo = String(data.get("motivo") || "").trim();
    const message = ["Hola Viex Salud, quisiera asesoría.", `Nombre: ${name}`, `Motivo: ${motivo}`, email ? `Correo: ${email}` : ""].filter(Boolean).join("\n");
    fetch("/api/aviso", {
      method: "POST", headers: { "Content-Type": "application/json" }, keepalive: true,
      body: JSON.stringify({ origen: "Formulario de contacto", nombre: name, email, datos: [["Correo", email], ["Motivo", motivo]] }),
    }).catch(() => {});
    window.open(`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`, "_blank", "noopener,noreferrer");
    document.getElementById("contact-status").textContent = "Continúa en WhatsApp y pulsa Enviar. Si no se abrió, permite las ventanas emergentes o utiliza el enlace de contacto directo.";
    trackConversion("contact_whatsapp_open", {form_id:"contact-form"}, "Contact", {});
  });

  const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!prefersReduced && "IntersectionObserver" in window) {
    const revealEls = document.querySelectorAll("[data-reveal]");
    revealEls.forEach((el) => el.classList.add("reveal-armed"));
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12 }
    );
    revealEls.forEach((el) => io.observe(el));
    // Safety net: never let a JS/observer hiccup permanently hide real content.
    setTimeout(() => revealEls.forEach((el) => el.classList.add("is-visible")), 4000);
  }

  /* Current year in footer */
  const yearEl = document.getElementById("year");
  if (yearEl) yearEl.textContent = new Date().getFullYear().toString();

  /* El título de la pestaña ya no se anima: Google lo leía y lo mostraba
     cortado en los resultados ("arnos — Viex Salud Gracias por visitar"),
     lo que espantaba visitas desde Google. Se deja el título real de cada página. */
})();
