import { CONFIG } from "./config.js";

const $ = (s, r = document) => r.querySelector(s);

/* ---------- API ---------- */
function urlApi() {
  const local = ["localhost", "127.0.0.1"].includes(location.hostname);
  const p = new URLSearchParams(location.search).get("api"); // só em desenvolvimento local
  return (local && p) || CONFIG.API_URL;
}

class ErroRede extends Error {}

async function chamar(metodo, corpo, params) {
  const base = urlApi();
  if (!base) throw new Error("API_URL não configurada");
  const url = new URL(base);
  if (params) Object.entries(params).forEach(([k, v]) => v && url.searchParams.set(k, v));
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const resp = await fetch(url, {
      method: metodo, signal: ctrl.signal,
      ...(corpo ? { headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(corpo) } : {})
    });
    if (!resp.ok) throw new ErroRede("http " + resp.status);
    const dados = await resp.json();
    if (dados.erro === "ocupado") throw new ErroRede("ocupado");
    return dados;
  } catch (e) {
    throw e instanceof ErroRede ? e : new ErroRede(e.message);
  } finally { clearTimeout(timer); }
}

/** Repete a chamada até dar certo, mostrando "Sem conexão" entre as tentativas. */
async function comRetry(fn) {
  for (;;) {
    try { const r = await fn(); esconderRede(); return r; }
    catch (e) { if (!(e instanceof ErroRede)) throw e; await pedirNovaTentativa(); }
  }
}
function pedirNovaTentativa() {
  const el = $("#erro-rede"); el.hidden = false;
  const btn = $("#btn-tentar"); btn.focus();
  return new Promise((ok) => btn.addEventListener("click", () => { el.hidden = true; ok(); }, { once: true }));
}
const esconderRede = () => { $("#erro-rede").hidden = true; };

/* ---------- estado ---------- */
const jogo = { nome: "", setor: "", palpite: 0 };

function deviceId() {
  let id = localStorage.getItem("quiz.device");
  if (!id) {
    id = (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 12));
    localStorage.setItem("quiz.device", id);
  }
  return id;
}
const guardar = (r) => localStorage.setItem("palpite.registro", JSON.stringify(r));
const lerGuardado = () => { try { return JSON.parse(localStorage.getItem("palpite.registro")); } catch { return null; } };

/* ---------- telas ---------- */
function mostrar(nome) {
  document.querySelectorAll(".tela").forEach((t) => {
    const alvo = t.dataset.tela === nome;
    t.hidden = !alvo;
    if (alvo) { t.classList.remove("entrando"); void t.offsetWidth; t.classList.add("entrando"); }
  });
  const h = document.querySelector(`[data-tela="${nome}"] h1, [data-tela="${nome}"] h2`);
  if (h) h.focus({ preventScroll: true });
}

function mascote(el, estado) {
  el.dataset.estado = estado;
  const src = CONFIG.POSES[estado];
  let img = el.querySelector("img.pose");
  if (src && !img) { img = document.createElement("img"); img.className = "pose"; img.alt = ""; el.append(img); }
  if (img && src) img.src = src;
  el.classList.toggle("com-pose", Boolean(src));
}
const sortear = (lista) => lista[Math.floor(Math.random() * lista.length)];
document.querySelectorAll(".mascote-slot").forEach((slot) => {
  mascote(slot, slot.dataset.estado);
});

function aplicarMarca() {
  const m = CONFIG.MARCA;
  document.title = m.titulo;
  document.querySelectorAll('[data-marca="titulo"]').forEach((e) => (e.textContent = m.titulo));
  document.querySelectorAll('[data-marca="selo"]').forEach((e) => (e.textContent = m.selo));
  if (m.logo) { const l = $(".logo"); l.src = m.logo; l.alt = m.selo; l.hidden = false; document.querySelectorAll(".selo").forEach((e) => (e.hidden = true)); }
}

/* ---------- entrada ---------- */
const form = $("#form-entrada");
const erroEntrada = $("#erro-entrada");
function erroForm(msg, campo) {
  erroEntrada.textContent = msg;
  form.querySelectorAll("input").forEach((i) => i.removeAttribute("aria-invalid"));
  if (campo) { campo.setAttribute("aria-invalid", "true"); campo.focus(); }
}

form.addEventListener("submit", (ev) => {
  ev.preventDefault();
  const nome = form.nome.value.replace(/\s+/g, " ").trim();
  const setor = form.setor.value.replace(/\s+/g, " ").trim();
  const txt = form.palpite.value.trim();
  if (nome.length < 2) return erroForm("Digite seu nome.", form.nome);
  if (setor.length < 2) return erroForm("Digite seu setor.", form.setor);
  if (!/^\d{1,7}$/.test(txt) || Number(txt) > 1000000) return erroForm("Digite o palpite só com números, de 0 a 1000000.", form.palpite);
  erroForm("");
  Object.assign(jogo, { nome, setor, palpite: Number(txt) });
  $("#conf-palpite").textContent = jogo.palpite.toLocaleString("pt-BR");
  $("#erro-confirmar").textContent = "";
  mostrar("confirmar");
});

$("#btn-corrigir").addEventListener("click", () => mostrar("entrada"));

$("#btn-enviar").addEventListener("click", async () => {
  const btn = $("#btn-enviar"); btn.disabled = true;
  try {
    const r = await comRetry(() => chamar("POST", { acao: "palpitar", nome: jogo.nome, setor: jogo.setor, palpite: jogo.palpite, deviceId: deviceId() }));
    if (r.ok) { guardar({ palpite: r.palpite, horario: r.horario }); return registrado(r); }
    if (r.erro === "ja_palpitou") return mostrar("jajogou");
    const campo = r.erro === "palpite_invalido" ? form.palpite : r.erro === "setor_invalido" ? form.setor : form.nome;
    mostrar("entrada");
    erroForm(r.mensagem || "Não deu para enviar. Confira os campos.", campo);
  } catch (e) {
    $("#erro-confirmar").textContent = e.message === "API_URL não configurada" ? "O palpite ainda não está pronto. Avise a organização." : "Algo deu errado. Tente de novo.";
  } finally { btn.disabled = false; }
});

function registrado(r) {
  $("#reg-palpite").textContent = r.palpite.toLocaleString("pt-BR");
  $("#reg-horario").textContent = r.horario;
  mostrar("registrado");
}

/* ---------- início ---------- */
function iniciarApp() {
  aplicarMarca();
  const g = lerGuardado();
  if (g && Number.isInteger(g.palpite)) return registrado(g); // este aparelho já palpitou
  mostrar("entrada");
}
/* prévia de telas para ajustes visuais: só funciona em localhost, ?previa=tela */
function previa() {
  const tela = new URLSearchParams(location.search).get("previa");
  if (!tela) return false;
  $("#conf-palpite").textContent = "1.234"; $("#reg-palpite").textContent = "1.234"; $("#reg-horario").textContent = "14:32:07";
  mostrar(tela);
  return true;
}
if (["localhost", "127.0.0.1"].includes(location.hostname) && previa()) { aplicarMarca(); } else iniciarApp();
