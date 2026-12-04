/* ============================================================
   ui.js - Small reusable helpers: modal, toast, table, escaping.
   ============================================================ */

const UI = (() => {

  // Protect user text from breaking HTML (prevents XSS)
  function esc(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  // Show a short message at the bottom of the screen
  function toast(message, type = "") {
    const el = document.getElementById("toast");
    el.textContent = message;
    el.className = "toast " + type;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.add("hidden"), 2600);
  }

  // Open a modal with a title, body HTML and a save callback.
  // onSave receives a FormData-like object of field values.
  function openModal({ title, fields, values = {}, onSave, saveLabel = "Save" }) {
    const backdrop = document.createElement("div");
    backdrop.className = "modal-backdrop";

    const inputs = fields.map(f => {
      const val = values[f.name] ?? "";
      let control;
      if (f.type === "select") {
        const opts = f.options.map(o => {
          const v = typeof o === "object" ? o.value : o;
          const t = typeof o === "object" ? o.label : o;
          return `<option value="${esc(v)}" ${String(v) === String(val) ? "selected" : ""}>${esc(t)}</option>`;
        }).join("");
        control = `<select name="${f.name}" ${f.required ? "required" : ""}><option value="">-- Select --</option>${opts}</select>`;
      } else if (f.type === "textarea") {
        control = `<textarea name="${f.name}">${esc(val)}</textarea>`;
      } else {
        control = `<input type="${f.type || "text"}" name="${f.name}" value="${esc(val)}"
          ${f.required ? "required" : ""} ${f.min !== undefined ? `min="${f.min}"` : ""}
          ${f.step ? `step="${f.step}"` : ""} ${f.placeholder ? `placeholder="${esc(f.placeholder)}"` : ""} />`;
      }
      return `<label class="${f.full ? "full" : ""}">${esc(f.label)}${control}</label>`;
    }).join("");

    backdrop.innerHTML = `
      <div class="modal" role="dialog" aria-modal="true">
        <div class="modal-header">
          <h3>${esc(title)}</h3>
          <button class="btn btn-light btn-small" data-close>✕</button>
        </div>
        <form>
          <div class="form-grid">${inputs}</div>
          <p class="error" data-error></p>
          <div class="modal-footer">
            <button type="button" class="btn btn-light" data-close>Cancel</button>
            <button type="submit" class="btn btn-primary">${esc(saveLabel)}</button>
          </div>
        </form>
      </div>`;

    const close = () => backdrop.remove();
    backdrop.addEventListener("click", e => { if (e.target === backdrop) close(); });
    backdrop.querySelectorAll("[data-close]").forEach(b => b.addEventListener("click", close));

    backdrop.querySelector("form").addEventListener("submit", async e => {
      e.preventDefault();
      const data = {};
      new FormData(e.target).forEach((v, k) => data[k] = v);
      const errorEl = backdrop.querySelector("[data-error]");
      const err = await onSave(data);
      if (err) { errorEl.textContent = err; return; }
      close();
    });

    document.body.appendChild(backdrop);
    backdrop.querySelector("input, select, textarea")?.focus();
  }

  // Ask yes/no before deleting
  function confirmBox(message) {
    return window.confirm(message);
  }

  return { esc, toast, openModal, confirmBox };
})();