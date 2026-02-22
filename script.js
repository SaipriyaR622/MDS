const API_KEY = 'db727460a806d27e08b05086078d1ea7';
let currentUser = null, viewedUser = null, activeSelection = null;
let currentArchiveTab = 'watched';
let isDragging = false, currentTarget = null, offset = { x: 0, y: 0 }, isPlaying = false;

function initArchive() {
    const session = localStorage.getItem('mas_user_session');
    if (session) {
        const data = localStorage.getItem(`mas_data_${session}`);
        if(data) {
            currentUser = JSON.parse(data);
            if(!currentUser.notes) currentUser.notes = [];
            viewedUser = currentUser;
            loadUserData();
            document.getElementById('auth').style.display = 'none';
            document.getElementById('mainNav').style.display = 'block';
            showPage('profile');
        }
    }
}

function handleLogin() {
    const input = document.getElementById('loginUser').value.trim();
    if (!input) return alert("ID Required");
    const id = input.startsWith('@') ? input : `@${input}`;
    const existing = localStorage.getItem(`mas_data_${id}`);
    currentUser = existing ? JSON.parse(existing) : {
        username: id, theme: 'default', boardColor: 'rgba(255,255,255,0.02)', bgMusic: "",
        bio: "Curator.", avatar: "https://i.pinimg.com/736x/73/73/9f/73739f82b84bab4034ed1617a2884017.jpg",
        posts: [], notes: [], followers: [], following: []
    };
    localStorage.setItem('mas_user_session', id);
    viewedUser = currentUser;
    saveAndSync();
    document.getElementById('auth').style.display = 'none';
    document.getElementById('mainNav').style.display = 'block';
    showPage('profile');
}

function loadUserData() {
    document.documentElement.setAttribute('data-theme', viewedUser.theme || 'default');
    document.getElementById('display-username').innerText = viewedUser.username;
    document.getElementById('display-bio').innerText = viewedUser.bio;
    document.getElementById('display-avatar').src = viewedUser.avatar;
    document.getElementById('followerCount').innerText = (viewedUser.followers || []).length;
    document.getElementById('followingCount').innerText = (viewedUser.following || []).length;
    
    if(viewedUser.username === currentUser.username) {
        document.getElementById('set-bio').value = currentUser.bio;
        document.getElementById('set-avatar').value = currentUser.avatar;
        document.getElementById('set-bg-music').value = currentUser.bgMusic || "";
    }

    // Ambient Audio Logic
    const musicID = viewedUser.bgMusic;
    const audioUI = document.getElementById('audio-ui');
    const container = document.getElementById('audio-container');
    if (musicID && musicID.trim() !== "") {
        container.innerHTML = `<iframe id="yt-player" width="200" height="200" src="https://www.youtube.com/embed/${musicID.trim()}?enablejsapi=1&autoplay=0&controls=0&loop=1&playlist=${musicID.trim()}" frameborder="0"></iframe>`;
        audioUI.style.display = "flex";
        isPlaying = false;
        document.getElementById('play-btn').innerText = "ACTIVATE AMBIENCE";
    } else {
        container.innerHTML = ""; audioUI.style.display = "none";
    }

    document.getElementById('canvasSpace').style.backgroundColor = viewedUser.boardColor || 'rgba(255,255,255,0.02)';
    renderCanvas();
}

/** TRAILER ENGINE **/
async function playTrailer(movieTitle) {
    if (isDragging) return; // Prevent trailer if dragging
    const searchRes = await fetch(`https://api.themoviedb.org/3/search/movie?api_key=${API_KEY}&query=${encodeURIComponent(movieTitle)}`);
    const searchData = await searchRes.json();
    
    if (searchData.results.length > 0) {
        const movieId = searchData.results[0].id;
        const videoRes = await fetch(`https://api.themoviedb.org/3/movie/${movieId}/videos?api_key=${API_KEY}`);
        const videoData = await videoRes.json();
        const trailer = videoData.results.find(v => v.type === "Trailer" && v.site === "YouTube");
        
        if (trailer) {
            // Mute Background Music
            const bgPlayer = document.getElementById('yt-player');
            if (bgPlayer && isPlaying) bgPlayer.contentWindow.postMessage('{"event":"command","func":"pauseVideo","args":""}', '*');

            document.getElementById('trailer-player').innerHTML = `<iframe width="100%" height="100%" src="https://www.youtube.com/embed/${trailer.key}?autoplay=1" frameborder="0" allow="autoplay" allowfullscreen></iframe>`;
            document.getElementById('trailer-modal').style.display = "flex";
        } else {
            alert("No trailer found for this entry.");
        }
    }
}

function closeTrailer() {
    document.getElementById('trailer-player').innerHTML = "";
    document.getElementById('trailer-modal').style.display = "none";
    // Resume Background Music
    const bgPlayer = document.getElementById('yt-player');
    if (bgPlayer && isPlaying) bgPlayer.contentWindow.postMessage('{"event":"command","func":"playVideo","args":""}', '*');
}

/** CANVAS CORE **/
function renderCanvas() {
    const canvas = document.getElementById('canvasSpace');
    const isMe = viewedUser.username === currentUser.username;
    const filteredPosts = viewedUser.posts.filter(p => p.status === currentArchiveTab || (!p.status && currentArchiveTab === 'watched'));
    document.getElementById('postCount').innerText = viewedUser.posts.filter(p => p.status === 'watched').length;

    let html = "";
    filteredPosts.forEach((p) => {
        const idx = viewedUser.posts.indexOf(p);
        const x = p.x || 10, y = p.y || 10, w = p.w || 120, r = p.r || 0;
        html += `
            <div class="movable-item" data-idx="${idx}" data-type="post" 
                 onclick="playTrailer('${p.title.replace(/'/g, "\\'")}')" ondblclick="flipPoster(this)"
                 style="left:${x}px; top:${y}px; width:${w}px; height:${w*1.5}px; transform:rotate(${r}deg); z-index:${idx}">
                <div class="poster-card"><div class="poster-front"><img src="${p.img}"><div class="poster-desc-overlay">${p.desc}</div></div><div class="poster-back"><p>${p.desc}</p></div></div>
                ${isMe ? `<div class="resize-handle" onmousedown="startResize(event, ${idx}, 'post')"></div><div class="rotate-handle" onmousedown="startRotate(event, ${idx}, 'post')"></div><button class="delete-canvas-btn" onclick="event.stopPropagation(); deletePost(${idx})">×</button>` : ''}
            </div>`;
    });

    (viewedUser.notes || []).forEach((n, nIdx) => {
        const x = n.x || 50, y = n.y || 50, w = n.w || 120, r = n.r || 0;
        html += `
            <div class="movable-item" data-idx="${nIdx}" data-type="note"
                 style="left:${x}px; top:${y}px; width:${w}px; height:${w}px; transform:rotate(${r}deg); z-index:1500;">
                <div class="sticky-note-paper"><textarea onchange="updateNoteText(${nIdx}, this.value)" ${!isMe ? 'disabled' : ''}>${n.text}</textarea></div>
                ${isMe ? `<div class="resize-handle" onmousedown="startResize(event, ${nIdx}, 'note')"></div><div class="rotate-handle" onmousedown="startRotate(event, ${nIdx}, 'note')"></div><button class="delete-canvas-btn" onclick="event.stopPropagation(); deleteNote(${nIdx})">×</button>` : ''}
            </div>`;
    });
    canvas.innerHTML = html;
    if (isMe) initDragListeners();
}

/** DRAG & INTERACTION **/
function initDragListeners() {
    document.querySelectorAll('.movable-item').forEach(item => {
        item.onmousedown = (e) => {
            if (e.target.className.includes('handle') || e.target.tagName === 'BUTTON' || e.target.tagName === 'TEXTAREA') return;
            isDragging = true; currentTarget = item;
            const rect = item.getBoundingClientRect();
            offset.x = e.clientX - rect.left; offset.y = e.clientY - rect.top;
            item.style.zIndex = 2500;
        };
    });
}

document.onmousemove = (e) => {
    if (!isDragging || !currentTarget) return;
    const canvasRect = document.getElementById('canvasSpace').getBoundingClientRect();
    let x = e.clientX - canvasRect.left - offset.x;
    let y = e.clientY - canvasRect.top - offset.y;
    x = Math.max(0, Math.min(x, canvasRect.width - currentTarget.offsetWidth));
    y = Math.max(0, Math.min(y, canvasRect.height - currentTarget.offsetHeight));
    currentTarget.style.left = x + 'px'; currentTarget.style.top = y + 'px';
};

document.onmouseup = () => {
    if (isDragging && currentTarget) {
        const idx = currentTarget.getAttribute('data-idx');
        const type = currentTarget.getAttribute('data-type');
        const list = type === 'post' ? currentUser.posts : currentUser.notes;
        list[idx].x = parseInt(currentTarget.style.left);
        list[idx].y = parseInt(currentTarget.style.top);
        saveAndSync();
    }
    setTimeout(() => isDragging = false, 50); // Slight delay to distinguish click vs drag
};

function togglePlayback() {
    const iframe = document.getElementById('yt-player');
    const btn = document.getElementById('play-btn');
    if (!iframe) return;
    if (!isPlaying) {
        iframe.contentWindow.postMessage('{"event":"command","func":"unMute","args":""}', '*');
        iframe.contentWindow.postMessage('{"event":"command","func":"playVideo","args":""}', '*');
        iframe.contentWindow.postMessage('{"event":"command","func":"setVolume","args":[50]}', '*');
        btn.innerText = "MUTE AMBIENCE"; isPlaying = true;
    } else {
        iframe.contentWindow.postMessage('{"event":"command","func":"pauseVideo","args":""}', '*');
        btn.innerText = "ACTIVATE AMBIENCE"; isPlaying = false;
    }
}

/** CORE HELPERS **/
function saveAndSync() { localStorage.setItem(`mas_data_${currentUser.username}`, JSON.stringify(currentUser)); loadUserData(); }
function flipPoster(el) { if(el.getAttribute('data-type') === 'post') el.classList.toggle('flipped'); }
function startResize(e, idx, type) { e.stopPropagation(); const p = e.target.parentElement; const sX = e.clientX, sW = parseInt(p.style.width); const onM = (me) => { const newW = Math.max(60, sW + (me.clientX - sX)); p.style.width = newW + 'px'; p.style.height = type === 'post' ? (newW * 1.5) + 'px' : newW + 'px'; }; const onU = () => { const list = type === 'post' ? currentUser.posts : currentUser.notes; list[idx].w = parseInt(p.style.width); saveAndSync(); document.removeEventListener('mousemove', onM); document.removeEventListener('mouseup', onU); }; document.addEventListener('mousemove', onM); document.addEventListener('mouseup', onU); }
function startRotate(e, idx, type) { e.stopPropagation(); const p = e.target.parentElement; const rect = p.getBoundingClientRect(); const cx = rect.left + rect.width/2, cy = rect.top + rect.height/2; const onM = (me) => { const deg = Math.atan2(me.clientY - cy, me.clientX - cx) * (180/Math.PI) + 90; p.style.transform = `rotate(${deg}deg)`; }; const onU = () => { const match = p.style.transform.match(/rotate\((.+)deg\)/); const list = type === 'post' ? currentUser.posts : currentUser.notes; list[idx].r = match ? parseFloat(match[1]) : 0; saveAndSync(); document.removeEventListener('mousemove', onM); document.removeEventListener('mouseup', onU); }; document.addEventListener('mousemove', onM); document.addEventListener('mouseup', onU); }
async function searchFilms() { const q = document.getElementById('movieSearch').value; if(q.length < 2) return; const res = await fetch(`https://api.themoviedb.org/3/search/movie?api_key=${API_KEY}&query=${encodeURIComponent(q)}`); const data = await res.json(); document.getElementById('searchResults').innerHTML = data.results.slice(0, 9).map(m => `<div onclick="selectMovie('${m.title.replace(/'/g, "\\'")}', '${m.poster_path}')"><img src="https://image.tmdb.org/t/p/w200${m.poster_path}"></div>`).join(''); document.getElementById('searchResults').classList.add('active'); }
function selectMovie(t, p) { activeSelection = { title: t, img: `https://image.tmdb.org/t/p/w500${p}` }; document.getElementById('selImg').src = activeSelection.img; document.getElementById('searchSection').style.display = 'none'; document.getElementById('selectedMovie').style.display = 'block'; }
function resetSearch() { activeSelection = null; document.getElementById('searchSection').style.display = 'block'; document.getElementById('selectedMovie').style.display = 'none'; }
function publish() { const d = document.getElementById('movieDesc').value; const s = document.querySelector('input[name="movieStatus"]:checked').value; if(!activeSelection || !d) return alert("Analysis missing."); currentUser.posts.unshift({ ...activeSelection, desc: d, status: s, x: 20, y: 20, w: 120, r: 0 }); saveAndSync(); resetSearch(); showPage('profile'); }
function addNote() { currentUser.notes.push({ text: "ETCH NOTE", x: 20, y: 20, w: 120, r: 0 }); saveAndSync(); }
function updateNoteText(idx, val) { currentUser.notes[idx].text = val; saveAndSync(); }
function updateMusic(val) { currentUser.bgMusic = val; saveAndSync(); }
function deleteNote(idx) { if(confirm("Discard?")) { currentUser.notes.splice(idx, 1); saveAndSync(); } }
function deletePost(idx) { if(confirm("Delete?")) { currentUser.posts.splice(idx, 1); saveAndSync(); } }
function setTheme(t) { currentUser.theme = t; saveAndSync(); }
function updateBoardColor(c) { currentUser.boardColor = c; saveAndSync(); }
function switchArchive(t) { currentArchiveTab = t; renderCanvas(); }
function logout() { localStorage.removeItem('mas_user_session'); location.reload(); }
function updateProfile() { currentUser.bio = document.getElementById('set-bio').value; currentUser.avatar = document.getElementById('set-avatar').value; saveAndSync(); }
function visitUser(u) { if (!u || u === currentUser.username) { viewedUser = currentUser; document.getElementById('visitor-badge').style.display = 'none'; } else { viewedUser = JSON.parse(localStorage.getItem(`mas_data_${u}`)); document.getElementById('visitor-badge').style.display = 'block'; } loadUserData(); showPage('profile'); }
function showPage(id) { document.querySelectorAll('.page').forEach(p => { p.classList.remove('active'); p.style.display = 'none'; }); const p = document.getElementById(id); p.style.display = (id === 'discover' || id === 'profile') ? 'block' : 'flex'; if(id === 'discover') renderSociety(); setTimeout(() => p.classList.add('active'), 50); }
function renderSociety() { const dir = document.getElementById('societyDirectory'); dir.innerHTML = ""; for(let i=0; i<localStorage.length; i++) { const key = localStorage.key(i); if(key.startsWith('mas_data_')) { const u = JSON.parse(localStorage.getItem(key)); if(u.username === currentUser.username) continue; dir.innerHTML += `<div class="box-panel" onclick="visitUser('${u.username}')" style="cursor:pointer; margin-bottom:15px; text-align:center;"><h4>${u.username}</h4></div>`; } } }