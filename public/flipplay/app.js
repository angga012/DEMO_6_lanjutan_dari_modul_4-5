const API_BASE_URL = window.FlipPlayConfig.apiBaseUrl.replace(/\/$/, '');
const TOKEN_KEY = 'flipplay.jwt';
const ROLE_KEY = 'flipplay.role';

const globalProgress = document.querySelector('#global-progress');
const appNotice = document.querySelector('#app-notice');
const authPanel = document.querySelector('#auth-panel');
const authMessage = document.querySelector('#auth-message');
const loginForm = document.querySelector('#login-form');
const registerForm = document.querySelector('#register-form');
const mediaForm = document.querySelector('#media-form');
const accountSummary = document.querySelector('#account-summary');
const logoutButton = document.querySelector('#logout-button');
const loginLink = document.querySelector('#login-link');
const studioNav = document.querySelector('#studio-nav');
const studioSection = document.querySelector('#creator-studio');
const collectionNav = document.querySelector('#collection-nav');
const collectionSection = document.querySelector('#my-collection');
const mediaGrid = document.querySelector('#media-grid');
const catalogStatus = document.querySelector('#catalog-status');
const catalogCount = document.querySelector('#catalog-count');
const catalogSearchForm = document.querySelector('#catalog-search-form');
const catalogSearchInput = document.querySelector('#catalog-search');
const studioMediaList = document.querySelector('#studio-media-list');
const studioStatus = document.querySelector('#studio-status');
const studioCount = document.querySelector('#studio-count');
const studioSearchForm = document.querySelector('#studio-search-form');
const studioSearchInput = document.querySelector('#studio-search');
const collectionList = document.querySelector('#collection-list');
const collectionStatus = document.querySelector('#collection-status');
const collectionCount = document.querySelector('#collection-count');
const cancelMediaEditButton = document.querySelector('#cancel-media-edit');
const mediaFormMessage = document.querySelector('#media-form-message');

let token = window.localStorage.getItem(TOKEN_KEY);
let currentUser = null;
let sessionReady = false;
let activeRequests = 0;
let catalogItems = [];
let studioItems = [];
let collectionItems = [];
let catalogSearchTimer;
let studioSearchTimer;
let editingMediaId = null;
let catalogRequestId = 0;
let studioRequestId = 0;

class ApiError extends Error {
    constructor(status, payload) {
        const safePayload = payload && typeof payload === 'object' ? payload : {};
        super(safePayload.message || `Permintaan gagal (HTTP ${status}).`);
        this.name = 'ApiError';
        this.status = status;
        this.payload = safePayload;
    }
}

function updateProgress(started) {
    activeRequests += started ? 1 : -1;
    globalProgress.hidden = activeRequests < 1;
}

async function apiRequest(path, { method = 'GET', body } = {}) {
    const isPublicAuthRequest = ['/auth/login', '/auth/register'].includes(path);
    if (!isPublicAuthRequest && token && !window.localStorage.getItem(TOKEN_KEY)) {
        handleExpiredSession();
        throw new ApiError(401, { message: 'Sesi berakhir. Silakan masuk kembali.' });
    }

    const headers = new Headers({ Accept: 'application/json' });
    if (token && !isPublicAuthRequest) {
        headers.set('Authorization', `Bearer ${token}`);
    }

    let requestBody = body;
    if (body !== undefined && !(body instanceof FormData)) {
        headers.set('Content-Type', 'application/json');
        requestBody = JSON.stringify(body);
    }

    updateProgress(true);
    try {
        const response = await fetch(`${API_BASE_URL}${path}`, {
            method,
            headers,
            body: requestBody,
        });
        const contentType = response.headers.get('content-type') || '';
        let payload = {};

        if (contentType.includes('application/json')) {
            payload = await response.json();
        } else if (response.ok && response.status !== 204) {
            throw new Error('API mengembalikan format respons yang tidak dikenal.');
        }

        if (!response.ok) {
            const error = new ApiError(response.status, payload);
            if (
                response.status === 401
                && token
                && !['/auth/login', '/auth/register', '/auth/logout'].includes(path)
            ) {
                handleExpiredSession();
            }
            throw error;
        }

        return payload;
    } finally {
        updateProgress(false);
    }
}

function setNotice(message, kind = '') {
    appNotice.textContent = message;
    appNotice.className = 'notice';
    if (kind) {
        appNotice.classList.add(`is-${kind}`);
    }
    appNotice.hidden = message.length === 0;
}

function setFormMessage(element, message, kind = '') {
    element.textContent = message;
    element.className = 'form-message';
    if (kind) {
        element.classList.add(`is-${kind}`);
    }
}

function setInlineMessage(element, message, kind = '') {
    element.textContent = message;
    element.className = element.className.replace(/\bis-(error|success)\b/g, '').trim();
    if (kind) {
        element.classList.add(`is-${kind}`);
    }
}

function errorMessage(error) {
    if (error instanceof TypeError) {
        return 'Tidak dapat terhubung ke API. Pastikan php artisan serve sedang berjalan.';
    }
    if (error instanceof ApiError) {
        if (error.status === 401) {
            return 'Sesi tidak valid atau telah berakhir. Silakan masuk kembali.';
        }
        if (error.status === 403) {
            return error.payload.message || 'Akses ditolak. Akun ini tidak memiliki izin untuk tindakan tersebut.';
        }
        if (error.status === 422) {
            return 'Periksa kembali data yang ditandai.';
        }
    }
    return error.message || 'Terjadi kesalahan. Silakan coba lagi.';
}

function clearValidation(form) {
    form.querySelectorAll('[data-error-for]').forEach((message) => {
        message.textContent = '';
        const input = form.elements.namedItem(message.dataset.errorFor);
        if (input instanceof HTMLElement) {
            input.removeAttribute('aria-invalid');
        }
    });
}

function showValidation(form, errors) {
    Object.entries(errors || {}).forEach(([name, messages]) => {
        const message = Array.from(form.querySelectorAll('[data-error-for]'))
            .find((element) => element.dataset.errorFor === name);
        const input = form.elements.namedItem(name);
        if (message) {
            message.textContent = Array.isArray(messages) ? messages.join(' ') : String(messages);
        }
        if (input instanceof HTMLElement) {
            input.setAttribute('aria-invalid', 'true');
        }
    });
}

function setButtonPending(button, pending, label) {
    const labelElement = button.querySelector('[data-button-label]');
    if (pending) {
        const pendingCount = Number(button.dataset.pendingCount || 0);
        if (pendingCount === 0) {
            button.dataset.originalLabel = labelElement ? labelElement.textContent : button.textContent;
            if (labelElement) {
                labelElement.textContent = label;
            } else {
                button.textContent = label;
            }
        }
        button.dataset.pendingCount = String(pendingCount + 1);
        button.disabled = true;
    } else {
        const pendingCount = Math.max(0, Number(button.dataset.pendingCount || 1) - 1);
        if (pendingCount > 0) {
            button.dataset.pendingCount = String(pendingCount);
            return;
        }
        button.disabled = false;
        const originalLabel = button.dataset.originalLabel || (labelElement ? labelElement.textContent : button.textContent);
        if (labelElement) {
            labelElement.textContent = originalLabel;
        } else {
            button.textContent = originalLabel;
        }
        delete button.dataset.pendingCount;
        delete button.dataset.originalLabel;
    }
}

function setAuthMode(mode) {
    const isLogin = mode === 'login';
    loginForm.hidden = !isLogin;
    registerForm.hidden = isLogin;
    document.querySelectorAll('[data-auth-mode]').forEach((tab) => {
        const selected = tab.dataset.authMode === mode;
        tab.classList.toggle('is-active', selected);
        tab.setAttribute('aria-selected', String(selected));
    });
    setFormMessage(authMessage, '');
    clearValidation(isLogin ? loginForm : registerForm);
}

document.querySelectorAll('[data-auth-mode]').forEach((tab) => {
    tab.addEventListener('click', () => setAuthMode(tab.dataset.authMode));
});

function clearSession() {
    window.localStorage.removeItem(TOKEN_KEY);
    window.localStorage.removeItem(ROLE_KEY);
    token = null;
    currentUser = null;
    authPanel.hidden = false;
    accountSummary.hidden = true;
    logoutButton.hidden = true;
    loginLink.hidden = false;
    studioNav.hidden = true;
    studioSection.hidden = true;
    collectionNav.hidden = true;
    collectionSection.hidden = true;
    studioMediaList.replaceChildren();
    studioStatus.textContent = '';
    studioCount.textContent = '';
    collectionList.replaceChildren();
    collectionStatus.textContent = '';
    collectionCount.textContent = '';
    collectionItems = [];
    renderCatalog(catalogItems);
}

function showLoginForStudio(message) {
    authPanel.hidden = false;
    setAuthMode('login');
    setNotice(message, 'error');
    if (window.location.hash !== '#auth-panel') {
        window.location.hash = '#auth-panel';
    }
}

function guardCreatorRoute() {
    if (window.location.hash !== '#creator-studio' || !sessionReady) {
        return;
    }

    if (token && !window.localStorage.getItem(TOKEN_KEY)) {
        handleExpiredSession();
    } else if (!token || !currentUser) {
        showLoginForStudio('Silakan masuk dengan akun creator untuk membuka Creator Studio.');
    } else if (currentUser.role !== 'creator') {
        showLoginForStudio('Akun user tidak memiliki akses ke Creator Studio. Masuk dengan akun creator.');
    }
}

function handleExpiredSession() {
    if (!token) {
        return;
    }
    clearSession();
    authPanel.hidden = false;
    setAuthMode('login');
    setNotice('Sesi berakhir atau token tidak valid. Silakan masuk kembali.', 'error');
    if (window.location.hash !== '#auth-panel') {
        window.location.hash = '#auth-panel';
    }
}

function setSession(user, jwt) {
    token = jwt;
    window.localStorage.setItem(TOKEN_KEY, jwt);
    window.localStorage.setItem(ROLE_KEY, user.role);
    currentUser = user;
    authPanel.hidden = true;
    accountSummary.textContent = `${user.name} · ${user.role}`;
    accountSummary.hidden = false;
    logoutButton.hidden = false;
    loginLink.hidden = true;

    const isCreator = user.role === 'creator';
    studioNav.hidden = !isCreator;
    studioSection.hidden = !isCreator;
    collectionNav.hidden = isCreator;
    collectionSection.hidden = isCreator;

    if (isCreator) {
        collectionItems = [];
        collectionList.replaceChildren();
        collectionStatus.textContent = '';
        collectionCount.textContent = '';
        loadStudioMedia();
    } else {
        loadCollection();
        studioItems = [];
        studioMediaList.replaceChildren();
        studioStatus.textContent = '';
        studioCount.textContent = '';
    }
    renderCatalog(catalogItems);
    guardCreatorRoute();
}

window.addEventListener('hashchange', guardCreatorRoute);

function mediaTypeLabel(type) {
    const labels = {
        anime: 'Anime',
        drama: 'Drama',
        manga: 'Manga',
        light_novel: 'Light novel',
    };
    return labels[type] || type;
}

function createMediaCard(media) {
    const card = document.createElement('article');
    card.className = 'media-card';

    const poster = document.createElement('div');
    poster.className = 'media-poster';
    const fallback = document.createElement('span');
    fallback.className = 'poster-fallback';
    fallback.textContent = media.title?.trim().charAt(0).toUpperCase() || 'F';
    poster.append(fallback);

    if (media.thumbnail_url) {
        const image = document.createElement('img');
        image.src = media.thumbnail_url;
        image.alt = `Cover ${media.title}`;
        image.loading = 'lazy';
        fallback.hidden = true;
        image.onerror = () => {
            image.remove();
            fallback.hidden = false;
        };
        poster.append(image);
    }

    const content = document.createElement('div');
    content.className = 'media-card-body';
    const meta = document.createElement('div');
    meta.className = 'media-meta';
    const type = document.createElement('span');
    type.className = 'media-type';
    type.textContent = mediaTypeLabel(media.type);
    const year = document.createElement('span');
    year.textContent = media.release_year || '';
    meta.append(type, year);

    const title = document.createElement('h3');
    title.textContent = media.title;
    const genre = document.createElement('p');
    genre.className = 'media-genre';
    genre.textContent = media.genre;
    content.append(meta, title, genre);

    if (media.synopsis) {
        const synopsis = document.createElement('p');
        synopsis.className = 'media-synopsis';
        synopsis.textContent = media.synopsis;
        content.append(synopsis);
    }

    const details = document.createElement('details');
    details.className = 'media-details';
    const detailsSummary = document.createElement('summary');
    detailsSummary.textContent = 'Detail media';
    const detailsList = document.createElement('dl');
    detailsList.className = 'media-details-list';

    const detailFields = [
        ['Jenis', mediaTypeLabel(media.type)],
        ['Genre', media.genre || '—'],
        ['Tahun rilis', media.release_year || '—'],
        ['Jumlah episode / bab', media.total_episodes_or_chapters ?? '—'],
        ['Status', media.status || '—'],
        ['Rating', media.rating ?? '—'],
        ['Sinopsis', media.synopsis || '—', true],
    ];
    detailFields.forEach(([label, value, wide = false]) => {
        const row = document.createElement('div');
        row.className = `media-detail-item${wide ? ' media-detail-item-wide' : ''}${label === 'Sinopsis' ? ' media-detail-synopsis' : ''}`;
        const term = document.createElement('dt');
        term.textContent = label;
        const description = document.createElement('dd');
        description.textContent = String(value);
        row.append(term, description);
        detailsList.append(row);
    });

    const fileRow = document.createElement('div');
    fileRow.className = 'media-detail-item media-detail-item-wide';
    const fileTerm = document.createElement('dt');
    fileTerm.textContent = 'URL file cover';
    const fileDescription = document.createElement('dd');
    if (media.thumbnail_url) {
        const fileLink = document.createElement('a');
        fileLink.href = media.thumbnail_url;
        fileLink.target = '_blank';
        fileLink.rel = 'noopener noreferrer';
        fileLink.textContent = media.thumbnail_url;
        fileLink.title = media.thumbnail_url;
        fileDescription.append(fileLink);
    } else {
        fileDescription.textContent = 'Belum ada file cover.';
    }
    fileRow.append(fileTerm, fileDescription);
    detailsList.append(fileRow);
    details.append(detailsSummary, detailsList);
    content.append(details);

    if (!currentUser || currentUser.role === 'user') {
        const actions = document.createElement('div');
        actions.className = 'media-actions';
        const collectionButton = document.createElement('button');
        collectionButton.type = 'button';
        collectionButton.className = 'button button-outline';
        const collectionMessage = document.createElement('p');
        collectionMessage.className = 'media-action-message';
        collectionMessage.setAttribute('role', 'status');

        if (!currentUser) {
            collectionButton.textContent = 'Masuk untuk menyimpan';
            collectionButton.addEventListener('click', () => {
                addToCollection(media, collectionButton, collectionMessage);
            });
        } else if (collectionItems.some((item) => item.id === media.id)) {
            collectionButton.textContent = 'Sudah di koleksi';
            collectionButton.disabled = true;
        } else {
            collectionButton.textContent = 'Tambah ke koleksi';
            collectionButton.addEventListener('click', () => addToCollection(media, collectionButton, collectionMessage));
        }

        actions.append(collectionButton, collectionMessage);
        content.append(actions);
    }
    card.append(poster, content);
    return card;
}

function renderCatalog(items) {
    catalogItems = items;
    mediaGrid.replaceChildren();
    items.forEach((media) => mediaGrid.append(createMediaCard(media)));
    catalogCount.textContent = `${items.length} konten`;
    catalogStatus.classList.remove('is-error');
    catalogStatus.textContent = items.length ? '' : 'Katalog masih kosong. Konten baru akan muncul di sini.';
}

async function loadCatalog(query = catalogSearchInput.value) {
    const requestId = ++catalogRequestId;
    const normalizedQuery = query.trim();
    const path = normalizedQuery ? `/media?search=${encodeURIComponent(normalizedQuery)}` : '/media';
    const searchButton = catalogSearchForm.querySelector('button[type="submit"]');
    setButtonPending(searchButton, true, 'Mencari...');
    catalogStatus.textContent = 'Memuat katalog FlipPlay...';
    catalogStatus.classList.remove('is-error');
    try {
        const result = await apiRequest(path);
        if (requestId !== catalogRequestId) {
            return;
        }
        if (!Array.isArray(result.data)) {
            throw new Error('Format data katalog dari API tidak sesuai.');
        }
        renderCatalog(result.data);
        catalogStatus.textContent = result.data.length || !normalizedQuery
            ? catalogStatus.textContent
            : 'Tidak ada media yang cocok dengan pencarian.';
    } catch (error) {
        if (requestId !== catalogRequestId) {
            return;
        }
        catalogCount.textContent = '';
        catalogStatus.textContent = `Katalog gagal dimuat. ${errorMessage(error)}`;
        catalogStatus.classList.add('is-error');
    } finally {
        setButtonPending(searchButton, false);
    }
}

async function addToCollection(media, button, message) {
    if (!currentUser) {
        button.disabled = true;
        try {
            await apiRequest('/auth/me');
            setNotice('Silakan masuk terlebih dahulu untuk menggunakan koleksi.', 'error');
        } catch (error) {
            setNotice(
                error instanceof ApiError && error.status === 401
                    ? 'Aksi ditolak. Silakan masuk terlebih dahulu.'
                    : `Tidak dapat memeriksa sesi. ${errorMessage(error)}`,
                'error',
            );
        } finally {
            button.disabled = false;
        }
        window.location.hash = '#auth-panel';
        return;
    }
    if (currentUser.role !== 'user') {
        setInlineMessage(message, 'Koleksi pribadi hanya tersedia untuk akun user.', 'error');
        return;
    }

    button.disabled = true;
    setInlineMessage(message, 'Menambahkan ke koleksi...');
    try {
        await apiRequest(`/users/${currentUser.id}/collection`, {
            method: 'POST',
            body: { media_id: media.id },
        });
        setInlineMessage(message, 'Berhasil ditambahkan.', 'success');
        await loadCollection();
    } catch (error) {
        setInlineMessage(message, errorMessage(error), 'error');
        button.disabled = false;
    }
}

function collectionStatusOptions(selected) {
    const options = [
        ['planned', 'Rencana'],
        ['in_progress', 'Sedang ditonton/dibaca'],
        ['completed', 'Selesai'],
        ['dropped', 'Ditinggalkan'],
    ];
    const select = document.createElement('select');
    select.name = 'collection_status';
    select.setAttribute('aria-label', 'Status koleksi');
    options.forEach(([value, label]) => {
        const option = document.createElement('option');
        option.value = value;
        option.textContent = label;
        option.selected = value === selected;
        select.append(option);
    });
    return select;
}

function labeledControl(labelText, control) {
    const label = document.createElement('label');
    label.append(document.createTextNode(labelText), control);
    return label;
}

function createCollectionCard(media) {
    const card = document.createElement('article');
    card.className = 'collection-card';

    const thumbnail = document.createElement('div');
    thumbnail.className = 'collection-thumb';
    const fallback = document.createElement('span');
    fallback.textContent = media.title?.trim().charAt(0).toUpperCase() || 'F';
    thumbnail.append(fallback);

    if (media.thumbnail_url) {
        const image = document.createElement('img');
        image.src = media.thumbnail_url;
        image.alt = `Cover ${media.title}`;
        image.loading = 'lazy';
        fallback.hidden = true;
        image.onerror = () => {
            image.remove();
            fallback.hidden = false;
        };
        thumbnail.append(image);
    }

    const content = document.createElement('div');
    content.className = 'collection-content';
    const title = document.createElement('h3');
    title.textContent = media.title;
    const detail = document.createElement('p');
    detail.className = 'collection-card-meta';
    detail.textContent = `${mediaTypeLabel(media.type)} · ${media.genre}`;
    content.append(title, detail);

    const collection = media.user_collection || {};
    const controls = document.createElement('div');
    controls.className = 'collection-controls';
    const status = collectionStatusOptions(collection.collection_status || 'planned');
    const progress = document.createElement('input');
    progress.name = 'progress';
    progress.type = 'number';
    progress.min = '0';
    progress.step = '1';
    progress.inputMode = 'numeric';
    progress.value = collection.progress ?? 0;
    progress.setAttribute('aria-label', 'Progres episode atau chapter');
    const rating = document.createElement('input');
    rating.name = 'user_rating';
    rating.type = 'number';
    rating.min = '0';
    rating.max = '10';
    rating.step = '1';
    rating.inputMode = 'numeric';
    rating.value = collection.user_rating ?? '';
    rating.setAttribute('aria-label', 'Rating pribadi 0 sampai 10');
    controls.append(
        labeledControl('Status', status),
        labeledControl('Progres', progress),
        labeledControl('Rating', rating),
    );

    const actions = document.createElement('div');
    actions.className = 'collection-actions';
    const saveButton = document.createElement('button');
    saveButton.type = 'button';
    saveButton.className = 'button button-primary';
    saveButton.textContent = 'Simpan';
    saveButton.addEventListener('click', () => {
        updateCollection(media.id, status.value, progress.value, rating.value, message, saveButton);
    });
    const removeButton = document.createElement('button');
    removeButton.type = 'button';
    removeButton.className = 'button button-danger';
    removeButton.textContent = 'Hapus';
    removeButton.addEventListener('click', () => {
        removeFromCollection(media.id, media.title, message, removeButton);
    });
    actions.append(saveButton, removeButton);

    const message = document.createElement('p');
    message.className = 'collection-item-message';
    message.setAttribute('role', 'status');
    content.append(controls, actions, message);
    card.append(thumbnail, content);
    return card;
}

function renderCollection() {
    collectionList.replaceChildren();
    collectionItems.forEach((media) => collectionList.append(createCollectionCard(media)));
    collectionCount.textContent = `${collectionItems.length} media`;
    collectionStatus.classList.remove('is-error');
    collectionStatus.textContent = collectionItems.length ? '' : 'Koleksimu masih kosong. Simpan media dari katalog.';
    renderCatalog(catalogItems);
}

async function loadCollection() {
    if (!currentUser || currentUser.role !== 'user') {
        return;
    }

    collectionStatus.textContent = 'Memuat koleksi...';
    collectionStatus.classList.remove('is-error');
    try {
        const result = await apiRequest(`/users/${currentUser.id}/collection`);
        if (!Array.isArray(result.data)) {
            throw new Error('Format data koleksi dari API tidak sesuai.');
        }
        collectionItems = result.data;
        renderCollection();
    } catch (error) {
        collectionCount.textContent = '';
        collectionStatus.textContent = `Koleksi gagal dimuat. ${errorMessage(error)}`;
        collectionStatus.classList.add('is-error');
    }
}

async function updateCollection(mediaId, status, progressValue, ratingValue, message, button) {
    button.disabled = true;
    setInlineMessage(message, 'Menyimpan perubahan...');
    const payload = {
        collection_status: status,
        progress: Number(progressValue || 0),
        user_rating: ratingValue === '' ? null : Number(ratingValue),
    };

    try {
        await apiRequest(`/users/${currentUser.id}/collection/${mediaId}`, {
            method: 'PATCH',
            body: payload,
        });
        setNotice('Koleksi berhasil diperbarui.', 'success');
        await loadCollection();
    } catch (error) {
        setInlineMessage(message, errorMessage(error), 'error');
        button.disabled = false;
    }
}

async function removeFromCollection(mediaId, title, message, button) {
    if (!window.confirm(`Hapus "${title}" dari koleksimu?`)) {
        return;
    }

    button.disabled = true;
    setInlineMessage(message, 'Menghapus dari koleksi...');
    try {
        await apiRequest(`/users/${currentUser.id}/collection/${mediaId}`, {
            method: 'DELETE',
        });
        setNotice('Media dihapus dari koleksi.', 'success');
        await loadCollection();
    } catch (error) {
        setInlineMessage(message, errorMessage(error), 'error');
        button.disabled = false;
    }
}

function renderStudioItem(media) {
    const item = document.createElement('article');
    item.className = 'studio-media-item';

    const thumbnail = document.createElement('div');
    thumbnail.className = 'studio-thumb';
    const fallback = document.createElement('span');
    fallback.textContent = media.title?.trim().charAt(0).toUpperCase() || 'F';
    thumbnail.append(fallback);

    if (media.thumbnail_url) {
        const image = document.createElement('img');
        image.src = media.thumbnail_url;
        image.alt = `Cover ${media.title}`;
        image.loading = 'lazy';
        fallback.hidden = true;
        image.onerror = () => {
            image.remove();
            fallback.hidden = false;
        };
        thumbnail.append(image);
    }

    const copy = document.createElement('div');
    copy.className = 'studio-item-copy';
    const title = document.createElement('h4');
    title.textContent = media.title;
    const detail = document.createElement('p');
    detail.textContent = `${mediaTypeLabel(media.type)} · ${media.genre} · ${media.status || 'ongoing'}`;
    copy.append(title, detail);
    if (media.thumbnail_url) {
        const fileLink = document.createElement('a');
        fileLink.className = 'studio-file-link';
        fileLink.href = media.thumbnail_url;
        fileLink.target = '_blank';
        fileLink.rel = 'noopener noreferrer';
        fileLink.textContent = media.thumbnail_url;
        fileLink.setAttribute('aria-label', `Buka file cover ${media.title}`);
        copy.append(fileLink);
    }

    const actions = document.createElement('div');
    actions.className = 'studio-item-actions';
    const editButton = document.createElement('button');
    editButton.type = 'button';
    editButton.className = 'button button-outline';
    editButton.textContent = 'Edit';
    editButton.addEventListener('click', () => startMediaEdit(media));
    const deleteButton = document.createElement('button');
    deleteButton.type = 'button';
    deleteButton.className = 'button button-danger';
    deleteButton.textContent = 'Hapus';
    deleteButton.addEventListener('click', () => deleteCreatorMedia(media));
    actions.append(editButton, deleteButton);

    item.append(thumbnail, copy, actions);
    return item;
}

async function loadStudioMedia(query = studioSearchInput.value) {
    if (!currentUser || currentUser.role !== 'creator') {
        return;
    }

    const requestId = ++studioRequestId;
    const normalizedQuery = query.trim();
    const path = normalizedQuery
        ? `/creator/media?search=${encodeURIComponent(normalizedQuery)}`
        : '/creator/media';
    const searchButton = studioSearchForm.querySelector('button[type="submit"]');
    setButtonPending(searchButton, true, 'Mencari...');
    studioStatus.textContent = 'Memuat konten studio...';
    studioStatus.classList.remove('is-error');
    try {
        const result = await apiRequest(path);
        if (requestId !== studioRequestId) {
            return;
        }
        if (!Array.isArray(result.data)) {
            throw new Error('Format data Creator Studio dari API tidak sesuai.');
        }
        studioItems = result.data;
        studioMediaList.replaceChildren();
        studioItems.forEach((media) => studioMediaList.append(renderStudioItem(media)));
        studioCount.textContent = `${studioItems.length} konten`;
        studioStatus.textContent = studioItems.length
            ? ''
            : normalizedQuery ? 'Tidak ada media yang cocok dengan pencarian.' : 'Kamu belum menerbitkan konten.';
    } catch (error) {
        if (requestId !== studioRequestId) {
            return;
        }
        studioCount.textContent = '';
        studioStatus.textContent = `Konten studio gagal dimuat. ${errorMessage(error)}`;
        studioStatus.classList.add('is-error');
    } finally {
        setButtonPending(searchButton, false);
    }
}

function startMediaEdit(media) {
    editingMediaId = media.id;
    [
        'title',
        'type',
        'genre',
        'release_year',
        'total_episodes_or_chapters',
        'status',
        'rating',
        'synopsis',
    ].forEach((name) => {
        mediaForm.elements.namedItem(name).value = media[name] ?? '';
    });

    clearValidation(mediaForm);
    setFormMessage(mediaFormMessage, `Mengedit "${media.title}". Pilih cover baru bila ingin menggantinya.`);
    mediaForm.querySelector('[data-button-label]').textContent = 'Simpan perubahan';
    cancelMediaEditButton.hidden = false;
    mediaForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function resetMediaEdit() {
    editingMediaId = null;
    mediaForm.reset();
    clearValidation(mediaForm);
    setFormMessage(mediaFormMessage, '');
    mediaForm.querySelector('[data-button-label]').textContent = 'Terbitkan konten';
    cancelMediaEditButton.hidden = true;
}

async function deleteCreatorMedia(media) {
    if (!window.confirm(`Hapus "${media.title}" dari katalog FlipPlay?`)) {
        return;
    }

    try {
        await apiRequest(`/creator/media/${media.id}`, { method: 'DELETE' });
        if (editingMediaId === media.id) {
            resetMediaEdit();
        }
        setNotice(`"${media.title}" berhasil dihapus.`, 'success');
        await Promise.all([
            loadCatalog(catalogSearchInput.value),
            loadStudioMedia(studioSearchInput.value),
        ]);
    } catch (error) {
        setNotice(`Media gagal dihapus. ${errorMessage(error)}`, 'error');
    }
}

cancelMediaEditButton.addEventListener('click', resetMediaEdit);

catalogSearchForm.addEventListener('submit', (event) => {
    event.preventDefault();
    loadCatalog(catalogSearchInput.value);
});

catalogSearchInput.addEventListener('input', () => {
    window.clearTimeout(catalogSearchTimer);
    catalogSearchTimer = window.setTimeout(() => loadCatalog(catalogSearchInput.value), 300);
});

studioSearchForm.addEventListener('submit', (event) => {
    event.preventDefault();
    loadStudioMedia(studioSearchInput.value);
});

studioSearchInput.addEventListener('input', () => {
    window.clearTimeout(studioSearchTimer);
    studioSearchTimer = window.setTimeout(() => loadStudioMedia(studioSearchInput.value), 300);
});

loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearValidation(loginForm);
    setFormMessage(authMessage, '');
    const button = loginForm.querySelector('button[type="submit"]');
    setButtonPending(button, true, 'Memeriksa akun...');

    try {
        const formData = new FormData(loginForm);
        const result = await apiRequest('/auth/login', {
            method: 'POST',
            body: Object.fromEntries(formData.entries()),
        });
        if (!result.token || !result.user) {
            throw new Error('Respons login tidak berisi sesi pengguna yang valid.');
        }
        setSession(result.user, result.token);
        loginForm.reset();
        setNotice(`Selamat datang, ${result.user.name}.`, 'success');
    } catch (error) {
        if (error instanceof ApiError && error.status === 422) {
            showValidation(loginForm, error.payload.errors);
        }
        setFormMessage(authMessage, errorMessage(error), 'error');
    } finally {
        setButtonPending(button, false);
    }
});

registerForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearValidation(registerForm);
    setFormMessage(authMessage, '');
    const button = registerForm.querySelector('button[type="submit"]');
    setButtonPending(button, true, 'Membuat akun...');

    try {
        const formData = new FormData(registerForm);
        const registration = Object.fromEntries(formData.entries());
        const result = await apiRequest('/auth/register', {
            method: 'POST',
            body: registration,
        });
        if (!result.user || result.user.role !== 'user') {
            throw new Error('API tidak mengembalikan akun dengan role user.');
        }

        registerForm.reset();
        loginForm.elements.namedItem('email').value = registration.email;
        setAuthMode('login');
        setFormMessage(authMessage, 'Akun berhasil dibuat. Silakan masuk dengan email dan password baru.', 'success');
        loginForm.elements.namedItem('password').focus();
    } catch (error) {
        if (error instanceof ApiError && error.status === 422) {
            showValidation(registerForm, error.payload.errors);
        }
        setFormMessage(authMessage, errorMessage(error), 'error');
    } finally {
        setButtonPending(button, false);
    }
});

mediaForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!token || !currentUser || currentUser.role !== 'creator') {
        setFormMessage(mediaFormMessage, 'Creator Studio hanya tersedia untuk akun creator.', 'error');
        return;
    }

    clearValidation(mediaForm);
    setFormMessage(mediaFormMessage, '');
    const button = mediaForm.querySelector('button[type="submit"]');
    setButtonPending(button, true, 'Mengunggah konten...');

    try {
        const isEditing = editingMediaId !== null;
        const formData = new FormData(mediaForm);
        const thumbnailInput = mediaForm.elements.namedItem('thumbnail');
        if (!thumbnailInput.files.length) {
            formData.delete('thumbnail');
        }
        if (formData.get('rating') === '') {
            formData.delete('rating');
        }
        const path = isEditing ? `/creator/media/${editingMediaId}` : '/creator/media';
        if (isEditing) {
            formData.append('_method', 'PATCH');
        }

        const result = await apiRequest(path, {
            method: 'POST',
            body: formData,
        });
        if (!result.data) {
            throw new Error('API tidak mengembalikan media yang berhasil disimpan.');
        }

        if (isEditing) {
            resetMediaEdit();
        } else {
            mediaForm.reset();
        }
        setFormMessage(
            mediaFormMessage,
            isEditing
                ? 'Perubahan berhasil disimpan.'
                : result.data.thumbnail_url
                    ? 'Konten dan cover berhasil diunggah.'
                    : 'Konten berhasil diterbitkan.',
            'success',
        );
        await Promise.all([
            loadCatalog(catalogSearchInput.value),
            loadStudioMedia(studioSearchInput.value),
        ]);
    } catch (error) {
        if (error instanceof ApiError && error.status === 422) {
            showValidation(mediaForm, error.payload.errors);
        }
        setFormMessage(mediaFormMessage, errorMessage(error), 'error');
    } finally {
        setButtonPending(button, false);
        button.querySelector('[data-button-label]').textContent = editingMediaId === null
            ? 'Terbitkan konten'
            : 'Simpan perubahan';
    }
});

logoutButton.addEventListener('click', async () => {
    setButtonPending(logoutButton, true, 'Keluar...');
    try {
        await apiRequest('/auth/logout', { method: 'POST' });
        clearSession();
        setNotice('Kamu sudah keluar. Token sesi telah dicabut oleh server.', 'success');
    } catch (error) {
        clearSession();
        setNotice(`Token dihapus dari browser, tetapi server belum mengonfirmasi logout: ${errorMessage(error)}`, 'error');
    } finally {
        setButtonPending(logoutButton, false);
    }
});

async function restoreSession() {
    if (!token) {
        window.localStorage.removeItem(ROLE_KEY);
        sessionReady = true;
        guardCreatorRoute();
        return;
    }

    setNotice('Memeriksa sesi login...');
    try {
        const result = await apiRequest('/auth/me');
        if (!result.user) {
            throw new Error('Profil pengguna tidak ditemukan pada respons API.');
        }
        setSession(result.user, token);
        setNotice(`Sesi aktif: ${result.user.name}.`, 'success');
    } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
            return;
        }
        setNotice(`Sesi tidak dapat diverifikasi. ${errorMessage(error)}`, 'error');
    } finally {
        sessionReady = true;
        guardCreatorRoute();
    }
}

loadCatalog();
restoreSession();
