// The site's own dropdown, in place of <select>: <pick-list class="pick"> with the same <option>s inside, the same value,
// disabled and "change". It opens a list in the site's style instead of the phone's wheel or menu.
class PickList extends HTMLElement {
  static formAssociated = true;   // a tap on the <label> around it opens it too

  constructor() {
    super();
    this.attachShadow({ mode: "open" }).innerHTML = `<style>:host { display: inline-grid; align-content: center; box-sizing: border-box; } :host([hidden]) { display: none; }
      span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }</style><span></span>`;
    this.addEventListener("click", () => this.open());
    this.addEventListener("keydown", e => { if (["Enter", " ", "ArrowDown", "ArrowUp"].includes(e.key)) { e.preventDefault(); e.stopPropagation(); this.open(); } });
    new MutationObserver(() => this.paint()).observe(this, { childList: true });
  }
  connectedCallback() {
    this.setAttribute("role", "combobox"); this.setAttribute("aria-haspopup", "listbox"); this.setAttribute("aria-expanded", "false");
    this.paint();
  }
  disconnectedCallback() { if (this.sheet) this.sheet.close(); }   // the page was drawn again, or left: its list goes too

  get options() { return [...this.querySelectorAll("option")]; }
  // the option set by value, else the one marked selected, else the first
  get current() { const all = this.options; return all.find(o => o.value === this.chosen) || all.find(o => o.hasAttribute("selected")) || all[0]; }
  get value() { const o = this.current; return o ? o.value : ""; }
  set value(v) { this.chosen = String(v); this.paint(); }
  get disabled() { return this.hasAttribute("disabled"); }
  set disabled(v) { if (!!v !== this.disabled) { this.toggleAttribute("disabled", !!v); this.paint(); } }

  paint() {
    const text = this.current ? this.current.textContent : "", span = this.shadowRoot.lastElementChild;
    if (span.textContent !== text) span.textContent = text;
    this.tabIndex = this.disabled ? -1 : 0;
    this.setAttribute("aria-disabled", String(this.disabled));
  }

  open() {
    if (this.disabled || this.sheet) return;
    const now = this.current, all = this.options, label = this.closest("label");
    const title = this.getAttribute("aria-label") || (label && label.querySelector("span") || {}).textContent || "Choose";
    const sheet = this.sheet = document.createElement("dialog"), head = document.createElement("h3"), list = document.createElement("div");
    sheet.className = "pick-sheet"; sheet.setAttribute("aria-label", title);
    head.textContent = title;
    list.setAttribute("role", "listbox"); list.setAttribute("aria-label", title);
    const buttons = all.map(o => {
      const b = document.createElement("button");
      b.type = "button"; b.textContent = o.textContent; b.setAttribute("role", "option"); b.setAttribute("aria-selected", String(o === now));
      if (o.style.color) b.style.setProperty("--tc", o.style.color);   // a driver's team colour
      b.addEventListener("click", () => {
        const changed = o !== now;
        sheet.close();
        if (!changed) return;
        this.value = o.value;
        this.dispatchEvent(new Event("change", { bubbles: true }));
      });
      return b;
    });
    list.append(...buttons); sheet.append(head, list);
    sheet.addEventListener("click", e => { if (e.target === sheet) sheet.close(); });   // outside it
    let typed = "", timer = 0;
    sheet.addEventListener("keydown", e => {
      e.stopPropagation();   // not the page's own keys as well
      const at = buttons.indexOf(document.activeElement);
      let to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: buttons.length - 1 }[e.key];
      if (to == null && e.key.length === 1 && e.key !== " " && !e.ctrlKey && !e.metaKey && !e.altKey) {   // typing finds a name, as in a <select>
        clearTimeout(timer); timer = setTimeout(() => { typed = ""; }, 700); typed += e.key.toLowerCase();
        to = buttons.findIndex(b => b.textContent.trim().toLowerCase().startsWith(typed));
      }
      if (to == null) return;
      e.preventDefault();
      if (buttons[to]) buttons[to].focus();
    });
    sheet.addEventListener("close", () => {
      sheet.remove(); this.sheet = null; this.setAttribute("aria-expanded", "false");
      if (this.isConnected) this.focus({ preventScroll: true });
    });
    document.body.append(sheet);
    sheet.showModal();
    this.setAttribute("aria-expanded", "true");
    const first = buttons[all.indexOf(now)];
    if (first) { first.focus({ preventScroll: true }); list.scrollTop = first.offsetTop - list.offsetTop - list.clientHeight / 2 + first.offsetHeight / 2; }
  }
}
customElements.define("pick-list", PickList);
