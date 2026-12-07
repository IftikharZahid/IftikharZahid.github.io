(function () {
  "use strict";

  // Load popover polyfill only when native Popover API is unavailable
  if (!Object.hasOwn(HTMLElement.prototype, "popover")) {
    const s = document.createElement("script");
    s.src = "https://unpkg.com/@oddbird/popover-polyfill@0.7.0/dist/popover.min.js";
    s.defer = true;
    document.head.appendChild(s);
  }

  // 1. Responsive Header Layout (Popover when narrow, inline nav buttons when row fits)
  const header = document.querySelector(".site-header");
  const headerInner = header ? header.querySelector(".header-inner") : null;
  const siteMenu = document.getElementById("site-menu");

  if (header && headerInner && siteMenu) {
    let lastWidth = header.clientWidth;

    const updateNavLayout = () => {
      const wasWide = header.classList.contains("is-wide");
      const wasOpen = !wasWide && siteMenu.matches(":popover-open");

      header.classList.add("is-measuring");
      header.classList.add("is-wide");
      siteMenu.removeAttribute("popover");

      const fits = headerInner.scrollWidth <= headerInner.clientWidth;

      if (fits) {
        header.classList.add("is-wide");
        siteMenu.removeAttribute("popover");
      } else {
        header.classList.remove("is-wide");
        siteMenu.setAttribute("popover", "auto");
        if (wasOpen && typeof siteMenu.showPopover === "function") {
          try {
            siteMenu.showPopover();
          } catch {
            // Ignore if not supported yet
          }
        }
      }

      requestAnimationFrame(() => {
        header.classList.remove("is-measuring");
      });
    };

    updateNavLayout();

    if ("ResizeObserver" in window) {
      const ro = new ResizeObserver(() => {
        const currentWidth = header.clientWidth;
        const isWide = header.classList.contains("is-wide");
        if (isWide || currentWidth > lastWidth) {
          lastWidth = currentWidth;
          updateNavLayout();
        } else {
          lastWidth = currentWidth;
        }
      });
      ro.observe(header);
      ro.observe(siteMenu);
    } else {
      window.addEventListener("resize", updateNavLayout);
    }
  }

  // 2. Accessible Tabbed Role Portals Showcase (keyboard arrows + beforematch)
  const tablists = document.querySelectorAll('[role="tablist"]');
  for (const tablist of tablists) {
    const tabs = Array.from(tablist.querySelectorAll('[role="tab"]'));
    const container = tablist.closest(".tabs-root");
    if (!container || tabs.length === 0) continue;

    const panels = Array.from(container.querySelectorAll('[role="tabpanel"]'));

    const selectTab = (nextTab, moveFocus) => {
      for (const tab of tabs) {
        const active = tab === nextTab;
        tab.setAttribute("aria-selected", String(active));
        tab.setAttribute("tabindex", active ? "0" : "-1");
      }
      for (const panel of panels) {
        const matches = panel.getAttribute("aria-labelledby") === nextTab.id;
        if (matches) {
          panel.removeAttribute("hidden");
          panel.setAttribute("tabindex", "0");
        } else {
          panel.hidden = "until-found";
          panel.removeAttribute("tabindex");
        }
      }
      if (moveFocus) {
        nextTab.focus();
      }
      nextTab.scrollIntoView({ block: "nearest", inline: "nearest" });
    };

    for (const tab of tabs) {
      tab.setAttribute(
        "tabindex",
        tab.getAttribute("aria-selected") === "true" ? "0" : "-1"
      );

      tab.addEventListener("click", () => selectTab(tab, false));

      tab.addEventListener("keydown", (event) => {
        const idx = tabs.indexOf(tab);
        let nextIdx = -1;
        if (event.key === "ArrowRight") nextIdx = (idx + 1) % tabs.length;
        else if (event.key === "ArrowLeft") nextIdx = (idx - 1 + tabs.length) % tabs.length;
        else if (event.key === "Home") nextIdx = 0;
        else if (event.key === "End") nextIdx = tabs.length - 1;
        if (nextIdx >= 0) {
          event.preventDefault();
          selectTab(tabs[nextIdx], true);
        }
      });
    }

    for (const panel of panels) {
      panel.addEventListener("beforematch", () => {
        const ownerId = panel.getAttribute("aria-labelledby");
        const ownerTab = tabs.find((t) => t.id === ownerId);
        if (ownerTab) selectTab(ownerTab, false);
      });
    }
  }

  // 3. Accordion Expand/Collapse All button (with fallback when commandfor is unsupported)
  const toggleAllButtons = document.querySelectorAll('[command="--toggle-all"]');
  for (const btn of toggleAllButtons) {
    const targetId = btn.getAttribute("commandfor");
    const accordion = targetId ? document.getElementById(targetId) : null;
    if (!accordion) continue;

    const runToggle = () => {
      const shouldExpand = btn.getAttribute("aria-expanded") !== "true";
      for (const d of accordion.querySelectorAll(":scope > details")) {
        d.open = shouldExpand;
      }
      btn.setAttribute("aria-expanded", String(shouldExpand));
    };

    if (Object.hasOwn(HTMLButtonElement.prototype, "commandForElement")) {
      accordion.addEventListener("command", (event) => {
        if (event.command !== "--toggle-all") return;
        runToggle();
      });
    } else {
      btn.addEventListener("click", runToggle);
    }

    accordion.addEventListener(
      "toggle",
      (event) => {
        if (!(event.target instanceof HTMLDetailsElement)) return;
        const items = accordion.querySelectorAll(":scope > details");
        const allOpen = Array.from(items).every((d) => d.open);
        btn.setAttribute("aria-expanded", String(allOpen));
      },
      { capture: true }
    );
  }

  // 4. Scroll reveal via IntersectionObserver (respects reduced motion)
  const revealNodes = document.querySelectorAll("[data-reveal]");
  if (
    revealNodes.length > 0 &&
    "IntersectionObserver" in window &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    const obs = new IntersectionObserver(
      (entries, observer) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.setAttribute("data-reveal", "visible");
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.12 }
    );
    for (const node of revealNodes) {
      obs.observe(node);
    }
  } else {
    for (const node of revealNodes) {
      node.setAttribute("data-reveal", "visible");
    }
  }

  // 5. Safe Form Handler for Data Deletion & Support Pages (zero dynamic HTML insertion)
  const setupEmailForm = (formId, statusId, mode) => {
    const form = document.getElementById(formId);
    const statusBox = document.getElementById(statusId);
    if (!form || !statusBox) return;

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (!form.checkValidity()) {
        form.reportValidity();
        return;
      }

      const data = new FormData(form);
      const fullName = String(data.get("fullName") || "").trim();
      const email = String(data.get("email") || "").trim();
      const role = String(data.get("role") || "").trim();
      const instCode = String(data.get("institutionCode") || "").trim();
      const scopeOrTopic = String(data.get("scope") || data.get("topic") || "").trim();
      const details = String(data.get("details") || "").trim();

      const subjectPrefix =
        mode === "deletion"
          ? "[IdaraNest] Account & Data Deletion Request"
          : "[IdaraNest Support] Institutional / App Inquiry";

      const lines = [
        `${subjectPrefix}`,
        `Package: com.idaranest.app`,
        `Full Name: ${fullName}`,
        `Email: ${email}`,
        `Role: ${role}`,
        `Institution Code: ${instCode || "N/A"}`,
        `${mode === "deletion" ? "Deletion Scope" : "Topic"}: ${scopeOrTopic}`,
        "",
        "Details:",
        details
      ];

      const bodyText = lines.join("\n");
      const mailtoUrl = `mailto:support@idaranest.com?cc=xahidcodes@gmail.com&subject=${encodeURIComponent(
        `${subjectPrefix} - ${fullName}`
      )}&body=${encodeURIComponent(bodyText)}`;

      statusBox.textContent =
        mode === "deletion"
          ? "Your deletion request summary is prepared. Your email client will open to send it to support@idaranest.com (CC: xahidcodes@gmail.com)."
          : "Your inquiry is prepared. Your email client will open to send it to our IdaraNest support team.";
      statusBox.hidden = false;

      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        navigator.clipboard.writeText(bodyText).catch(() => {});
      }

      window.location.href = mailtoUrl;
    });
  };

  setupEmailForm("deletion-form", "deletion-status", "deletion");
  setupEmailForm("support-form", "support-status", "support");
})();
