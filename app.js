import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, updateProfile, signOut } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js";
import { getFirestore, collection, addDoc, getDocs, doc, getDoc, setDoc, updateDoc, deleteDoc, query, orderBy, where, serverTimestamp, arrayUnion, arrayRemove } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";
import { getStorage } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-storage.js";
import { APP_CONFIG, firebaseConfig } from "./config.js";
import { uploadVideoFile } from "./uploader.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const storage = getStorage(app);

document.title = `${APP_CONFIG.brandName} — Видеохостинг`;
document.querySelectorAll("[data-brand-name]").forEach((el) => (el.textContent = APP_CONFIG.brandName));

const $ = (id) => document.getElementById(id);
let currentUser = null, isRegisterMode = false, uploadSource = "file";
let activeNav = "home", activeCategory = "Все", searchText = "";
let allVideos = [], currentVideo = null, mySubs = new Set();

const showStatus = (msg) => {
  const el = $("statusMsg");
  el.textContent = msg || "";
  el.classList.toggle("hidden", !msg);
};

const escapeHtml = (s) => String(s || "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));

$("themeBtn").onclick = () => document.documentElement.classList.toggle("dark");
$("menuBtn").onclick = () => $("sidebar").classList.toggle("hidden");
$("logoBtn").onclick = () => { activeNav = "home"; showFeed(); renderVideos(); };

$("authOpenBtn").onclick = () => $("authModal").classList.remove("hidden");
$("authCloseBtn").onclick = () => $("authModal").classList.add("hidden");
$("authToggleMode").onclick = () => {
  isRegisterMode = !isRegisterMode;
  $("authTitle").textContent = isRegisterMode ? `Регистрация в ${APP_CONFIG.brandName}` : `Вход в ${APP_CONFIG.brandName}`;
  $("authSubmitBtn").textContent = isRegisterMode ? "Создать аккаунт" : "Войти";
  $("authToggleMode").textContent = isRegisterMode ? "Уже есть аккаунт? Войти" : "Нет аккаунта? Зарегистрироваться";
  $("authName").classList.toggle("hidden", !isRegisterMode);
};

$("authForm").onsubmit = async (e) => {
  e.preventDefault();
  const email = $("authEmail").value.trim(), password = $("authPassword").value;
  const name = $("authName").value.trim() || email.split("@")[0];
  $("authError").classList.add("hidden");
  try {
    if (isRegisterMode) {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(cred.user, { displayName: name });
      await setDoc(doc(db, "users", cred.user.uid), { name, email, createdAt: serverTimestamp() });
    } else {
      await signInWithEmailAndPassword(auth, email, password);
    }
    $("authModal").classList.add("hidden");
    $("authForm").reset();
  } catch (err) {
    $("authError").textContent = err.message;
    $("authError").classList.remove("hidden");
  }
};

$("logoutBtn").onclick = () => signOut(auth);

onAuthStateChanged(auth, async (user) => {
  currentUser = user;
  if (user) {
    const display = user.displayName || user.email.split("@")[0];
    $("authOpenBtn").classList.add("hidden");
    $("uploadOpenBtn").classList.remove("hidden");
    $("userMenu").classList.remove("hidden");
    $("userNameLabel").textContent = display;
    $("userAvatar").textContent = display[0].toUpperCase();
    const snap = await getDocs(query(collection(db, "subscriptions"), where("subscriberId", "==", user.uid)));
    mySubs = new Set(snap.docs.map((d) => d.data().authorId));
  } else {
    $("authOpenBtn").classList.remove("hidden");
    $("uploadOpenBtn").classList.add("hidden");
    $("userMenu").classList.add("hidden");
    mySubs.clear();
  }
  renderVideos();
});

$("uploadOpenBtn").onclick = () => $("uploadModal").classList.remove("hidden");
$("uploadCloseBtn").onclick = () => $("uploadModal").classList.add("hidden");

$("sourceFileBtn").onclick = () => {
  uploadSource = "file";
  $("fileSourceBox").classList.remove("hidden");
  $("urlSourceBox").classList.add("hidden");
  $("sourceFileBtn").className = "flex-1 py-1.5 rounded-lg bg-red-600 text-white text-sm font-medium";
  $("sourceUrlBtn").className = "flex-1 py-1.5 rounded-lg bg-zinc-200 dark:bg-zinc-800 text-sm font-medium";
};

$("sourceUrlBtn").onclick = () => {
  uploadSource = "url";
  $("urlSourceBox").classList.remove("hidden");
  $("fileSourceBox").classList.add("hidden");
  $("sourceUrlBtn").className = "flex-1 py-1.5 rounded-lg bg-red-600 text-white text-sm font-medium";
  $("sourceFileBtn").className = "flex-1 py-1.5 rounded-lg bg-zinc-200 dark:bg-zinc-800 text-sm font-medium";
};

$("uploadForm").onsubmit = async (e) => {
  e.preventDefault();
  if (!currentUser) return;
  $("uploadError").classList.add("hidden");
  $("uploadSubmitBtn").disabled = true;

  try {
    let videoUrl = "", storagePath = "";
    if (uploadSource === "file") {
      const file = $("videoFile").files[0];
      $("uploadProgressWrap").classList.remove("hidden");
      const res = await uploadVideoFile({
        storage,
        userId: currentUser.uid,
        file,
        onProgress: (pct) => {
          $("uploadProgressBar").style.width = `${pct}%`;
          $("uploadProgressText").textContent = `Загрузка: ${pct}%`;
        }
      });
      videoUrl = res.videoUrl;
      storagePath = res.storagePath;
    } else {
      videoUrl = $("videoUrl").value.trim();
      if (!videoUrl) throw new Error("Укажите ссылку на MP4.");
    }

    await addDoc(collection(db, "videos"), {
      title: $("videoTitle").value.trim(),
      description: $("videoDesc").value.trim(),
      category: $("videoCategory").value,
      videoUrl,
      storagePath,
      thumbUrl: $("thumbUrl").value.trim(),
      authorId: currentUser.uid,
      authorName: currentUser.displayName || currentUser.email.split("@")[0],
      likes: [],
      createdAt: serverTimestamp()
    });

    $("uploadModal").classList.add("hidden");
    $("uploadForm").reset();
    $("uploadProgressWrap").classList.add("hidden");
    await loadVideos();
  } catch (err) {
    $("uploadError").textContent = "Ошибка: " + err.message;
    $("uploadError").classList.remove("hidden");
  } finally {
    $("uploadSubmitBtn").disabled = false;
  }
};

document.querySelectorAll(".nav-btn").forEach((b) => (b.onclick = () => { activeNav = b.dataset.nav; showFeed(); renderVideos(); }));
document.querySelectorAll(".cat-btn").forEach((b) => (b.onclick = () => {
  activeCategory = b.dataset.cat;
  document.querySelectorAll(".cat-btn").forEach((x) => (x.className = "cat-btn px-3 py-1.5 rounded-lg text-sm bg-zinc-200 dark:bg-ytpanel shrink-0"));
  b.className = "cat-btn px-3 py-1.5 rounded-lg text-sm font-medium bg-zinc-900 text-white dark:bg-white dark:text-zinc-900 shrink-0";
  renderVideos();
}));
$("searchBtn").onclick = () => { searchText = $("searchInput").value.trim().toLowerCase(); showFeed(); renderVideos(); };
$("searchInput").oninput = () => { searchText = $("searchInput").value.trim().toLowerCase(); renderVideos(); };
$("backToFeedBtn").onclick = () => { $("watchPlayer").pause(); showFeed(); };

function showFeed() {
  $("watchSection").classList.add("hidden");
  $("feedSection").classList.remove("hidden");
  $("categoriesBar").classList.remove("hidden");
}

async function loadVideos() {
  try {
    showStatus("");
    const snap = await getDocs(query(collection(db, "videos"), orderBy("createdAt", "desc")));
    allVideos = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    renderVideos();
  } catch (err) {
    showStatus("Не удалось загрузить ленту: " + err.message);
  }
}

function renderVideos() {
  const grid = $("videoGrid");
  grid.innerHTML = "";
  const list = allVideos.filter((v) => {
    if (activeNav === "mine" && (!currentUser || v.authorId !== currentUser.uid)) return false;
    if (activeNav === "subs" && !mySubs.has(v.authorId)) return false;
    if (activeCategory !== "Все" && v.category !== activeCategory) return false;
    if (searchText && !`${v.title} ${v.authorName}`.toLowerCase().includes(searchText)) return false;
    return true;
  });
  $("emptyState").classList.toggle("hidden", list.length > 0);
  list.forEach((v) => {
    const card = document.createElement("div");
    card.className = "cursor-pointer group";
    const thumb = v.thumbUrl
      ? `<img src="${v.thumbUrl}" class="w-full h-full object-cover group-hover:scale-105 transition" />`
      : `<div class="w-full h-full flex items-center justify-center bg-zinc-800 text-zinc-400 text-3xl">▶</div>`;
    card.innerHTML = `<div class="aspect-video rounded-xl overflow-hidden bg-zinc-900">${thumb}</div><div class="mt-2.5 flex gap-2.5"><div class="w-8 h-8 rounded-full bg-red-600 text-white flex items-center justify-center text-xs font-bold shrink-0">${(v.authorName || "U")[0].toUpperCase()}</div><div class="min-w-0"><h3 class="text-sm font-semibold line-clamp-2">${escapeHtml(v.title)}</h3><p class="text-xs text-zinc-500 mt-0.5">${escapeHtml(v.authorName || "Автор")} • ${escapeHtml(v.category || "")}</p></div></div>`;
    card.onclick = () => openWatch(v);
    grid.appendChild(card);
  });
}

async function openWatch(video) {
  currentVideo = video;
  $("feedSection").classList.add("hidden");
  $("categoriesBar").classList.add("hidden");
  $("watchSection").classList.remove("hidden");
  $("watchPlayer").src = video.videoUrl;
  $("watchTitle").textContent = video.title;
  $("watchAuthorName").textContent = video.authorName || "Автор";
  $("watchAuthorAvatar").textContent = (video.authorName || "A")[0].toUpperCase();
  $("watchCategory").textContent = video.category || "";
  $("watchDescription").textContent = video.description || "";
  $("likeCount").textContent = (video.likes || []).length;
  $("deleteVideoBtn").classList.toggle("hidden", !currentUser || currentUser.uid !== video.authorId);
  $("subscribeBtn").textContent = mySubs.has(video.authorId) ? "Вы подписаны" : "Подписаться";
  await loadComments(video.id);
}

$("likeBtn").onclick = async () => {
  if (!currentUser || !currentVideo) return alert("Войдите, чтобы поставить лайк");
  const ref = doc(db, "videos", currentVideo.id);
  const has = (currentVideo.likes || []).includes(currentUser.uid);
  await updateDoc(ref, { likes: has ? arrayRemove(currentUser.uid) : arrayUnion(currentUser.uid) });
  const fresh = await getDoc(ref);
  currentVideo = { id: fresh.id, ...fresh.data() };
  $("likeCount").textContent = (currentVideo.likes || []).length;
};

$("subscribeBtn").onclick = async () => {
  if (!currentUser || !currentVideo || currentUser.uid === currentVideo.authorId) return;
  const subId = `${currentUser.uid}_${currentVideo.authorId}`;
  const ref = doc(db, "subscriptions", subId);
  if (mySubs.has(currentVideo.authorId)) { await deleteDoc(ref); mySubs.delete(currentVideo.authorId); }
  else { await setDoc(ref, { subscriberId: currentUser.uid, authorId: currentVideo.authorId, createdAt: serverTimestamp() }); mySubs.add(currentVideo.authorId); }
  $("subscribeBtn").textContent = mySubs.has(currentVideo.authorId) ? "Вы подписаны" : "Подписаться";
};

$("deleteVideoBtn").onclick = async () => {
  if (!currentUser || !currentVideo || currentUser.uid !== currentVideo.authorId) return;
  if (!confirm("Удалить видео?")) return;
  await deleteDoc(doc(db, "videos", currentVideo.id));
  $("watchPlayer").pause();
  showFeed();
  await loadVideos();
};

async function loadComments(videoId) {
  const snap = await getDocs(query(collection(db, "videos", videoId, "comments"), orderBy("createdAt", "desc")));
  $("commentCount").textContent = snap.size;
  $("commentsList").innerHTML = "";
  snap.forEach((d) => {
    const c = d.data();
    const el = document.createElement("div");
    el.className = "p-3 rounded-lg bg-zinc-100 dark:bg-ytpanel text-sm";
    el.innerHTML = `<div class="font-semibold text-xs mb-1">${escapeHtml(c.authorName || "Гость")}</div><div>${escapeHtml(c.text)}</div>`;
    $("commentsList").appendChild(el);
  });
}

$("commentForm").onsubmit = async (e) => {
  e.preventDefault();
  if (!currentUser || !currentVideo) return alert("Войдите, чтобы оставить комментарий");
  const text = $("commentInput").value.trim();
  if (!text) return;
  await addDoc(collection(db, "videos", currentVideo.id, "comments"), {
    text, authorId: currentUser.uid, authorName: currentUser.displayName || currentUser.email.split("@")[0], createdAt: serverTimestamp()
  });
  $("commentInput").value = "";
  await loadComments(currentVideo.id);
};

loadVideos();