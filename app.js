/* ============================================================
   Parcel Label Printer — app.js
   Structure:
     1. Storage keys & state
     2. DOM references
     3. Utilities (toast, timestamp, escaping, digit spacing)
     4. Persistence (load / save)
     5. Label card markup & barcode/QR renderers
     6. Queue rendering
     7. Order text parser (Bengali digits, parcel ID extraction)
     8. Events (parse, add, delete, print one/all, PDF export, clear all)
     9. Initialization
   ============================================================ */
(function () {
  // --- 1. Storage Keys ---
  const STORAGE_KEYS = {
    LABELS: "tahiya_label_queue_v1",
    MERCHANT_ID: "tahiya_merchant_id_v1",
  };

  // --- State ---
  let labels = [];

  // --- 2. DOM Elements ---
  const elForm = document.getElementById("labelForm");
  const elMerchantId = document.getElementById("inputMerchantId");
  const elParcelId = document.getElementById("inputParcelId");
  const elNote = document.getElementById("inputNote");
  const elOrderText = document.getElementById("inputOrderText");
  const elBtnParseOrder = document.getElementById("btnParseOrder");

  const elLabelsGrid = document.getElementById("labelsGrid");
  const elEmptyState = document.getElementById("emptyState");
  const elPrintAllBtn = document.getElementById("btnPrintAll");
  const elPrintAllText = document.getElementById("printAllLabelText");
  const elClearAllBtn = document.getElementById("btnClearAll");
  const elDownloadPdfBtn = document.getElementById("btnDownloadPdf");
  const elDownloadPdfText = document.getElementById("downloadPdfText");

  // Modal elements
  const elConfirmModal = document.getElementById("confirmModal");
  const elConfirmCancel = document.getElementById("confirmCancelBtn");
  const elConfirmOk = document.getElementById("confirmOkBtn");

  // --- 3. Utilities ---

  // Toast Notification
  function showToast(message, type = "info") {
    const container = document.getElementById("toastContainer");
    const toast = document.createElement("div");
    const bgClass =
      type === "success"
        ? "bg-emerald-600 text-white"
        : type === "error"
          ? "bg-red-600 text-white"
          : "bg-slate-800 text-white";

    toast.className = `toast-enter px-4 py-2.5 rounded-lg shadow-lg text-xs font-semibold ${bgClass}`;
    toast.textContent = message;
    container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = "0";
      toast.style.transition = "opacity 0.25s ease";
      setTimeout(() => toast.remove(), 250);
    }, 2200);
  }

  // Format Timestamp (DD/MM/YY hh:mmam/pm)
  function getFormattedTimestamp() {
    const now = new Date();
    const dd = String(now.getDate()).padStart(2, "0");
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const yy = String(now.getFullYear()).slice(-2);
    let hours = now.getHours();
    const minutes = String(now.getMinutes()).padStart(2, "0");
    const ampm = hours >= 12 ? "pm" : "am";
    hours = hours % 12;
    hours = hours ? hours : 12;
    const hh = String(hours).padStart(2, "0");
    return `${dd}/${mm}/${yy} ${hh}:${minutes}${ampm}`;
  }

  // Escape HTML to prevent XSS
  function escapeHtml(str) {
    if (str === undefined || str === null) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  // Spaced Parcel ID digits (e.g. "3 3 7 9 8 3 4 1 5")
  function spacedDigits(id) {
    return String(id || "")
      .split("")
      .join(" ");
  }

  // --- 4. Persistence ---

  function loadState() {
    try {
      const savedMerchant = localStorage.getItem(STORAGE_KEYS.MERCHANT_ID);
      elMerchantId.value = savedMerchant || "DM5MMHT7";

      const savedLabels = localStorage.getItem(STORAGE_KEYS.LABELS);
      if (savedLabels) {
        labels = JSON.parse(savedLabels);
      }
    } catch (err) {
      console.error("Error loading from localStorage:", err);
      labels = [];
    }
  }

  function saveLabels() {
    try {
      localStorage.setItem(STORAGE_KEYS.LABELS, JSON.stringify(labels));
    } catch (err) {
      showToast("Storage full or unavailable", "error");
    }
  }

  // --- 5. Label card markup & barcode/QR renderers ---

  // Shared by screen preview & PDF export
  function labelSheetHtml(lbl) {
    const safeParcel = escapeHtml(lbl.parcelId);
    const safeMerchant = escapeHtml(lbl.merchantId || "—");
    const safeNote = escapeHtml(lbl.note || "");
    const safeCod = escapeHtml((lbl.cod || "").trim() || "00");
    const safeTime = escapeHtml(lbl.printedAt || getFormattedTimestamp());

    return `
      <!-- ACTUAL PRINTABLE LABEL CARD (2 x 3 in) -->
      <div class="label-sheet size-2x3 p-2.5">
        <div>
          <!-- 1. BARCODE SECTION -->
          <div class="py-1 flex flex-col items-center">
            <svg class="barcode-svg" id="barcode-${lbl.id}"></svg>
            <div class="text-[13px] font-extrabold tracking-[0.18em] text-black mt-1 leading-none">${spacedDigits(lbl.parcelId)}</div>
          </div>

          <div class="border-t border-neutral-300 my-1.5"></div>

          <!-- 2. MIDDLE 2-COLUMN GRID: QR CODE + DETAILS -->
          <div class="flex items-center gap-3 py-1">
            <!-- Left: QR Code -->
            <div class="qr-container w-[64px] h-[64px] flex-shrink-0 bg-white" id="qr-${lbl.id}"></div>

            <!-- Right: SF-ID + Merchant ID -->
            <div class="flex-1 leading-[1.3]">
              <div class="text-[7.5px] uppercase tracking-wider text-neutral-500 font-semibold">SF-ID</div>
              <div class="text-[12px] font-extrabold text-black leading-tight mt-0.5 break-all">${safeParcel}</div>
              <div class="text-[8px] text-neutral-600 mt-1.5">Merchant ID: <span class="font-bold text-black">${safeMerchant}</span></div>
            </div>
          </div>

          <div class="border-t border-neutral-300 my-1.5"></div>

          <!-- 3. INLINE EDITABLE NOTE SECTION -->
          <div class="grid grid-cols-[44px_1fr] gap-x-1.5 text-[8.5px] leading-[1.35] py-0.5 items-start">
            <div class="text-[7.5px] uppercase tracking-wider text-neutral-500 font-semibold pt-[1px]">Note</div>
            <div class="bg-neutral-50 border border-neutral-200 rounded px-1 py-0.5 min-h-[14px]">
              <span
                class="editable-note bn-font italic text-black"
                contenteditable="true"
                spellcheck="false"
                data-id="${lbl.id}"
                title="Click to edit note (auto-saves)"
              >${safeNote}</span>
            </div>
          </div>

          <!-- 4. CASH ON DELIVERY BOX -->
          <div class="mt-2 border-[2px] border-black px-2 py-1.5 flex items-center justify-between">
            <span class="text-[8.5px] font-semibold tracking-wider text-black">CASH ON DELIVERY</span>
            <span class="bn-font text-[13px] font-extrabold text-black leading-none">৳ ${safeCod}</span>
          </div>
        </div>

        <!-- 5. FOOTER -->
        <div class="pt-2 mt-1 border-t border-neutral-200 flex items-center justify-between text-[7px] text-neutral-600 leading-none">
          <span>Printed: ${safeTime}</span>
          <span class="flex items-center gap-1 font-bold text-black">
            <svg class="w-2.5 h-2.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
              <path d="M12 2L2 12l10 10 10-10L12 2z" fill="#111" stroke="#111"/>
              <path d="M12 2l5 10-5 10-5-10 5-10z" fill="#fff"/>
            </svg>
            steadfast
          </span>
          <span class="text-neutral-500">steadfast.com.bd</span>
        </div>
      </div>
    `;
  }

  function drawBarcode(el, value) {
    try {
      if (el && window.JsBarcode) {
        JsBarcode(el, value, {
          format: "CODE128",
          lineColor: "#000000",
          width: 1.6,
          height: 36,
          displayValue: false,
          margin: 0,
        });
      }
    } catch (e) {
      console.warn("Barcode error for", value, e);
    }
  }

  function drawQr(el, value) {
    try {
      if (el && window.QRCode) {
        el.innerHTML = "";
        new QRCode(el, {
          text: String(value),
          width: 96,
          height: 96,
          colorDark: "#000000",
          colorLight: "#ffffff",
          correctLevel: QRCode.CorrectLevel.M,
        });
      }
    } catch (e) {
      console.warn("QR error for", value, e);
    }
  }

  // --- 6. Queue Rendering ---

  function renderLabels() {
    const count = labels.length;
    elPrintAllText.textContent = `Print All Labels (${count})`;
    elDownloadPdfText.textContent = `Download PDF (${count})`;
    elDownloadPdfBtn.disabled = count === 0;
    elDownloadPdfBtn.classList.toggle("opacity-50", count === 0);
    elDownloadPdfBtn.classList.toggle("cursor-not-allowed", count === 0);
    elPrintAllBtn.disabled = count === 0;
    elPrintAllBtn.classList.toggle("opacity-50", count === 0);
    elPrintAllBtn.classList.toggle("cursor-not-allowed", count === 0);

    if (count === 0) {
      elLabelsGrid.innerHTML = "";
      elEmptyState.classList.remove("hidden");
      return;
    }
    elEmptyState.classList.add("hidden");

    elLabelsGrid.innerHTML = labels
      .map(
        (lbl, idx) => `
        <div class="label-wrapper flex flex-col gap-2" data-id="${lbl.id}">
          <!-- Action Bar above each card (hidden when printing) -->
          <div class="no-print flex items-center justify-between px-1 text-xs">
            <span class="font-bold text-slate-600">#${idx + 1} · ${escapeHtml(lbl.parcelId)}</span>
            <div class="flex items-center gap-1.5">
              <button
                type="button"
                class="btn-print-one bg-white hover:bg-blue-50 text-blue-700 border border-slate-300 hover:border-blue-300 font-semibold px-2 py-0.5 rounded shadow-sm transition cursor-pointer"
                data-id="${lbl.id}"
                title="Print only this label"
              >
                Print
              </button>
              <button
                type="button"
                class="btn-delete-one bg-white hover:bg-red-50 text-red-600 border border-slate-300 hover:border-red-300 font-semibold px-2 py-0.5 rounded shadow-sm transition cursor-pointer"
                data-id="${lbl.id}"
                title="Remove from queue"
              >
                Delete
              </button>
            </div>
          </div>

          ${labelSheetHtml(lbl)}
        </div>
      `,
      )
      .join("");

    // Generate real barcodes and QR codes after DOM insertion
    labels.forEach((lbl) => {
      drawBarcode(document.getElementById(`barcode-${lbl.id}`), lbl.parcelId);
      drawQr(document.getElementById(`qr-${lbl.id}`), lbl.parcelId);
    });
  }

  // --- 7. Order Text Parser ---
  // Converts Bengali digits, finds the parcel ID (SF-ID), and puts the
  // remaining lines into the note field.
  const BN_DIGITS = {
    "০": "0",
    "১": "1",
    "২": "2",
    "৩": "3",
    "৪": "4",
    "৫": "5",
    "৬": "6",
    "৭": "7",
    "৮": "8",
    "৯": "9",
  };

  function normalizeDigits(str) {
    return String(str).replace(/[০-৯]/g, (d) => BN_DIGITS[d] || d);
  }

  function parseOrderText(raw) {
    const text = normalizeDigits(raw);
    const lines = text
      .split(/\n+/)
      .map((l) => l.trim())
      .filter(Boolean);

    let parcelId = "";
    const noteLines = [];

    for (const line of lines) {
      if (!parcelId) {
        // Prefer an explicitly labeled ID (id:, sf-id, parcel id, cn...)
        const labeled = line.match(
          /(?:^|\s)(?:sf[\s-]?id|parcel(?:\s?id)?|id|consignment|cn|tracking)\s*[:#=\-]?\s*(\d{6,15})\b/i,
        );
        // Otherwise take the first standalone 8-12 digit number,
        // skipping Bangladeshi phone numbers (01..., +8801..., 8801...)
        const plain = line.match(/(?<!\d)(\d{8,12})(?!\d)/);
        const isPhoneLike = /^(\+?8801|01)\d{8,9}$/.test(
          plain ? plain[1] : "",
        );
        if (plain && !isPhoneLike) {
          parcelId = plain[1];
          continue;
        }
      }
      noteLines.push(line);
    }

    return { parcelId, note: noteLines.join("\n") };
  }

  // --- 8. Events ---

  // Parse pasted order text into the form
  elBtnParseOrder.addEventListener("click", () => {
    const raw = elOrderText.value;
    if (!raw.trim()) {
      showToast("Paste an order message first", "error");
      return;
    }

    const { parcelId, note } = parseOrderText(raw);
    if (parcelId) {
      elParcelId.value = parcelId;
    }
    if (note) {
      elNote.value = note;
    }

    if (parcelId) {
      showToast(`Parsed parcel ID ${parcelId}`, "success");
      elOrderText.value = "";
      elParcelId.focus();
    } else {
      showToast("No parcel ID found — fill it in manually", "error");
      elParcelId.focus();
    }
  });

  // Add Label Form Submit
  elForm.addEventListener("submit", function (e) {
    e.preventDefault();

    const merchantId = elMerchantId.value.trim() || "DM5MMHT7";
    const parcelId = elParcelId.value.trim();

    if (!parcelId) {
      showToast("Parcel ID is required", "error");
      return;
    }

    // Persist Merchant ID so it carries over to every future parcel
    localStorage.setItem(STORAGE_KEYS.MERCHANT_ID, merchantId);

    const newLabel = {
      id:
        "lbl_" +
        Date.now() +
        "_" +
        Math.random().toString(36).slice(2, 6),
      merchantId,
      parcelId,
      note: elNote.value.trim(),
      cod: "00",
      printedAt: getFormattedTimestamp(),
    };

    labels.push(newLabel);
    saveLabels();
    renderLabels();

    // Clear only Parcel ID & Note for super fast bulk entry
    elParcelId.value = "";
    elNote.value = "";
    elParcelId.focus();

    showToast(`Added parcel ${parcelId} to queue`, "success");
  });

  // Delegated Clicks (Delete / Print One)
  elLabelsGrid.addEventListener("click", function (e) {
    const deleteBtn = e.target.closest(".btn-delete-one");
    if (deleteBtn) {
      const id = deleteBtn.dataset.id;
      labels = labels.filter((l) => l.id !== id);
      saveLabels();
      renderLabels();
      showToast("Label removed from queue");
      return;
    }

    const printOneBtn = e.target.closest(".btn-print-one");
    if (printOneBtn) {
      const wrapper = printOneBtn.closest(".label-wrapper");
      if (!wrapper) return;

      document.body.classList.add("print-single");
      wrapper.classList.add("printing-target");

      window.print();

      // Cleanup after print dialog closes
      setTimeout(() => {
        document.body.classList.remove("print-single");
        wrapper.classList.remove("printing-target");
      }, 300);
    }
  });

  // Inline Editable Note Auto-Save
  elLabelsGrid.addEventListener("input", function (e) {
    const noteEl = e.target.closest(".editable-note");
    if (!noteEl) return;
    const id = noteEl.dataset.id;
    const target = labels.find((l) => l.id === id);
    if (target) {
      target.note = noteEl.innerText;
      saveLabels();
    }
  });

  elLabelsGrid.addEventListener(
    "blur",
    function (e) {
      const noteEl = e.target.closest(".editable-note");
      if (!noteEl) return;
      const id = noteEl.dataset.id;
      const target = labels.find((l) => l.id === id);
      if (target) {
        target.note = noteEl.innerText.trim();
        saveLabels();
      }
    },
    true,
  );

  // Print All Labels
  elPrintAllBtn.addEventListener("click", () => {
    if (labels.length === 0) return;
    window.print();
  });

  // Download Labels as PDF (one 2x3in page per label)
  // Renders each label at true print scale (2in x 3in @ 96dpi =
  // 192 x 288 CSS px, 0.12in padding) so the PDF matches page prints.
  const PRINT_PX_W = 192; // 2in @ 96dpi
  const PRINT_PX_H = 288; // 3in @ 96dpi
  const PRINT_PX_PAD = 11.52; // 0.12in @ 96dpi

  async function renderPrintCanvas(lbl) {
    const holder = document.createElement("div");
    holder.style.cssText =
      "position:fixed;left:-10000px;top:0;background:#ffffff;";
    document.body.appendChild(holder);
    holder.innerHTML = labelSheetHtml(lbl);

    const sheet = holder.querySelector(".label-sheet");
    sheet.classList.remove("size-2x3", "p-2.5");
    sheet.style.cssText = `box-sizing:border-box;width:${PRINT_PX_W}px;height:${PRINT_PX_H}px;padding:${PRINT_PX_PAD}px;overflow:hidden;position:relative;background:#ffffff;box-shadow:none;`;

    drawBarcode(sheet.querySelector(".barcode-svg"), lbl.parcelId);
    drawQr(sheet.querySelector(".qr-container"), lbl.parcelId);

    try {
      return await html2canvas(sheet, {
        scale: 4,
        backgroundColor: "#ffffff",
        logging: false,
      });
    } finally {
      holder.remove();
    }
  }

  elDownloadPdfBtn.addEventListener("click", async () => {
    if (labels.length === 0) return;

    elDownloadPdfBtn.disabled = true;
    elDownloadPdfBtn.classList.add("opacity-50", "cursor-not-allowed");
    showToast("Generating PDF...", "info");

    try {
      const { jsPDF } = window.jspdf;
      const pdf = new jsPDF({
        orientation: "portrait",
        unit: "in",
        format: [2, 3],
      });

      for (let i = 0; i < labels.length; i++) {
        const canvas = await renderPrintCanvas(labels[i]);
        const img = canvas.toDataURL("image/jpeg", 0.95);
        if (i > 0) pdf.addPage([2, 3], "portrait");
        // Inset the sticker slightly so printer margins can't clip it
        const inset = 0.07; // inches on every side
        pdf.addImage(
          img,
          "JPEG",
          inset,
          inset,
          2 - inset * 2,
          3 - inset * 2,
        );
      }

      pdf.save(`parcel-labels-${labels.length}.pdf`);
      showToast("PDF downloaded", "success");
    } catch (err) {
      console.error("PDF generation failed:", err);
      showToast("Could not generate PDF", "error");
    } finally {
      elDownloadPdfBtn.disabled = false;
      elDownloadPdfBtn.classList.remove(
        "opacity-50",
        "cursor-not-allowed",
      );
    }
  });

  // Clear All (Custom Modal)
  elClearAllBtn.addEventListener("click", () => {
    if (labels.length === 0) {
      showToast("Queue is already empty");
      return;
    }
    elConfirmModal.classList.remove("hidden");
    elConfirmModal.classList.add("flex");
  });

  elConfirmCancel.addEventListener("click", () => {
    elConfirmModal.classList.add("hidden");
    elConfirmModal.classList.remove("flex");
  });

  elConfirmOk.addEventListener("click", () => {
    labels = [];
    saveLabels();
    renderLabels();
    elConfirmModal.classList.add("hidden");
    elConfirmModal.classList.remove("flex");
    showToast("All labels cleared");
  });

  // --- 9. Initialization ---
  loadState();
  renderLabels();
  elParcelId.focus();
})();
