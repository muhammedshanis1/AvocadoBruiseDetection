const state = {
  hdrFile: null,
  imgFile: null,
  hdrText: "",
  meta: null,
};

const pages = {
  1: document.getElementById("page-1"),
  2: document.getElementById("page-2"),
  3: document.getElementById("page-3"),
};

const steps = Array.from(document.querySelectorAll(".step"));
function setStep(stepNum){
  steps.forEach(s => {
    const n = Number(s.dataset.step);
    s.classList.toggle("active", n === stepNum);
    s.classList.toggle("done", n < stepNum);
  });
}

function showPage(n){
  Object.values(pages).forEach(p => p.classList.remove("active"));
  pages[n].classList.add("active");
  setStep(n);
  window.scrollTo({ top: 0, behavior: "smooth" });
}

// Helpers
function prettyBytes(bytes){
  if (!Number.isFinite(bytes)) return "—";
  const units = ["B","KB","MB","GB","TB"];
  let i = 0, v = bytes;
  while (v >= 1024 && i < units.length - 1){ v /= 1024; i++; }
  return `${v.toFixed(v < 10 && i > 0 ? 2 : 1)} ${units[i]}`;
}

function parseEnviHdr(text){
  const cleaned = text.replace(/\r/g,"").trim();
  const lines = cleaned.split("\n");
  const out = {};

  let i = 0;
  while (i < lines.length){
    let line = lines[i].trim();
    i++;
    if (!line || line.startsWith(";")) continue;

    if (line.includes("=") && line.includes("{") && !line.includes("}")){
      while (i < lines.length && !line.includes("}")){
        line += "\n" + lines[i];
        i++;
      }
    }

    const eq = line.indexOf("=");
    if (eq === -1) continue;

    const key = line.slice(0, eq).trim().toLowerCase();
    let value = line.slice(eq+1).trim();

    if (value.startsWith("{")){
      const inside = value.slice(value.indexOf("{")+1, value.lastIndexOf("}") === -1 ? value.length : value.lastIndexOf("}"));
      const parts = inside.split(",").map(p => p.trim()).filter(Boolean);
      out[key] = parts.map(p => {
        const n = Number(p);
        return Number.isFinite(n) ? n : p.replace(/^"|"$/g,"");
      });
    } else {
      value = value.replace(/^"|"$/g,"");
      const n = Number(value);
      out[key] = (value !== "" && Number.isFinite(n)) ? n : value;
    }
  }

  return {
    raw: out,
    samples: Number.isFinite(Number(out.samples)) ? Number(out.samples) : null,
    lines: Number.isFinite(Number(out.lines)) ? Number(out.lines) : null,
    bands: Number.isFinite(Number(out.bands)) ? Number(out.bands) : null,
    dataType: Number.isFinite(Number(out["data type"])) ? Number(out["data type"]) : null,
    interleave: out.interleave ? String(out.interleave).toLowerCase() : null,
    byteOrder: Number.isFinite(Number(out["byte order"])) ? Number(out["byte order"]) : null,
    wavelengths: Array.isArray(out.wavelength) ? out.wavelength : null
  };
}

function bytesPerValue(dataType){
  switch (dataType){
    case 1: return 1;
    case 2: return 2;
    case 3: return 4;
    case 4: return 4;
    case 5: return 8;
    case 12:return 2;
    default:return null;
  }
}

function expectedCubeBytes(meta){
  if (!meta || !meta.samples || !meta.lines || !meta.bands || !meta.dataType) return null;
  const b = bytesPerValue(meta.dataType);
  if (!b) return null;
  return meta.samples * meta.lines * meta.bands * b;
}

function setPill(el, ok, text){
  el.classList.remove("pill-ok","pill-warn","pill-info");
  el.classList.add(ok ? "pill-ok" : "pill-warn");
  el.textContent = text;
}

// Page 1 buttons
document.getElementById("go-upload").addEventListener("click", () => showPage(2));
document.getElementById("scroll-about").addEventListener("click", () => {
  document.getElementById("about").scrollIntoView({ behavior:"smooth", block:"start" });
});

// Page 2 upload
const hdrInput = document.getElementById("hdr-input");
const imgInput = document.getElementById("img-input");
const pickHdr = document.getElementById("pick-hdr");
const pickImg = document.getElementById("pick-img");
const goInsights = document.getElementById("go-insights");

const hdrPill = document.getElementById("hdr-pill");
const imgPill = document.getElementById("img-pill");

const uploadError = document.getElementById("upload-error");

function showError(msg){
  uploadError.hidden = false;
  uploadError.textContent = "⚠️ " + msg;
}
function clearError(){
  uploadError.hidden = true;
  uploadError.textContent = "";
}

function updateAnalyzeButton(){
  const ok = !!(state.hdrFile && state.imgFile && state.meta && state.meta.samples && state.meta.lines && state.meta.bands && state.meta.dataType);
  goInsights.disabled = !ok;
}

async function handleHdrFile(file){
  clearError();
  if (!file) return;
  if (!file.name.toLowerCase().endsWith(".hdr")){
    showError("Please upload a .hdr file (ENVI header).");
    return;
  }
  state.hdrFile = file;
  state.hdrText = await file.text();
  state.meta = parseEnviHdr(state.hdrText);
  setPill(hdrPill, true, "📄 " + file.name);
  updateAnalyzeButton();
}

async function handleImgFile(file){
  clearError();
  if (!file) return;
  if (!file.name.toLowerCase().endsWith(".img")){
    showError("Please upload a .img file (ENVI cube data).");
    return;
  }
  state.imgFile = file;
  setPill(imgPill, true, "🖼️ " + file.name);
  updateAnalyzeButton();
}

pickHdr.addEventListener("click", () => hdrInput.click());
pickImg.addEventListener("click", () => imgInput.click());

hdrInput.addEventListener("change", (e) => handleHdrFile(e.target.files?.[0]));
imgInput.addEventListener("change", (e) => handleImgFile(e.target.files?.[0]));

document.getElementById("back-to-1").addEventListener("click", () => showPage(1));

goInsights.addEventListener("click", () => {
  renderInsights();
  showPage(3);
});

// Drag & drop
const dropzone = document.getElementById("dropzone");
dropzone.addEventListener("dragover", (e) => {
  e.preventDefault();
  dropzone.classList.add("dragover");
});
dropzone.addEventListener("dragleave", () => dropzone.classList.remove("dragover"));
dropzone.addEventListener("drop", async (e) => {
  e.preventDefault();
  dropzone.classList.remove("dragover");
  clearError();

  const files = Array.from(e.dataTransfer.files || []);
  for (const f of files){
    const name = f.name.toLowerCase();
    if (name.endsWith(".hdr")) await handleHdrFile(f);
    if (name.endsWith(".img")) await handleImgFile(f);
  }
});

// Page 3 panels
const filesPanel = document.getElementById("files-panel");
const metaPanel  = document.getElementById("meta-panel");
const outputPanel= document.getElementById("output-panel");

function renderInsights(){
  const exp = expectedCubeBytes(state.meta);

  filesPanel.innerHTML = `
    <div style="line-height:1.75; font-size:13px;">
      <div><b>Header:</b> ${state.hdrFile ? state.hdrFile.name : "—"}</div>
      <div><b>Cube:</b> ${state.imgFile ? state.imgFile.name : "—"}</div>
      <div><b>.img size:</b> ${state.imgFile ? prettyBytes(state.imgFile.size) : "—"}</div>
      <div><b>Expected size:</b> ${prettyBytes(exp)}</div>
    </div>
  `;

  const m = state.meta || {};
  const wl = m?.wavelengths?.length
    ? m.wavelengths.slice(0, 12).join(", ") + (m.wavelengths.length > 12 ? " …" : "")
    : null;

  metaPanel.innerHTML = `
    <div style="font-size:13px; color: rgba(255,255,255,.78); line-height:1.7;">
      <div><b>Samples:</b> ${m.samples ?? "?"}</div>
      <div><b>Lines:</b> ${m.lines ?? "?"}</div>
      <div><b>Bands:</b> ${m.bands ?? "?"}</div>
      <div><b>Data type:</b> ${m.dataType ?? "?"}</div>
      <div><b>Interleave:</b> ${m.interleave ?? "?"}</div>
      <div><b>Byte order:</b> ${m.byteOrder ?? "?"}</div>
      <div><b>Wavelengths:</b> ${wl ? wl : "<span style='color:rgba(255,255,255,.55)'>Not found in header</span>"}</div>
    </div>
  `;

  const rel = (exp && state.imgFile) ? Math.abs(state.imgFile.size - exp) / Math.max(1, exp) : 0.08;
  const confidence = Math.max(0.55, Math.min(0.93, 0.82 - rel));
  const label =
    confidence > 0.80 ? "High bruise likelihood (demo)" :
    confidence > 0.67 ? "Moderate bruise likelihood (demo)" :
    "Low-to-moderate bruise likelihood (demo)";

  outputPanel.innerHTML = `
    <div style="display:flex; flex-direction:column; gap:10px;">
      <div class="pill pill-info">🧪 Demo Output (Placeholder)</div>
      <div style="font-size:13px; color: rgba(255,255,255,.72); line-height:1.7;">
        <div><b>Prediction:</b> ${label}</div>
        <div><b>Confidence:</b> ${(confidence * 100).toFixed(1)}%</div>
        <div style="margin-top:8px; color: rgba(255,255,255,.55);">
          Replace this later with your model output, bruise mask overlay, plots, and report export options.
        </div>
      </div>
    </div>
  `;
}

// Page 3 buttons
document.getElementById("back-to-2").addEventListener("click", () => showPage(2));
document.getElementById("reset").addEventListener("click", () => {
  state.hdrFile = null;
  state.imgFile = null;
  state.hdrText = "";
  state.meta = null;

  hdrInput.value = "";
  imgInput.value = "";

  hdrPill.className = "pill";
  hdrPill.textContent = "📄 .hdr missing";
  imgPill.className = "pill";
  imgPill.textContent = "🖼️ .img missing";

  goInsights.disabled = true;
  clearError();
  showPage(1);
});

showPage(1);
