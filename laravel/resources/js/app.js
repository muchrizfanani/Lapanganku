//
const tokenKey = 'lapanganku.apiToken';
const flashKey = 'lapanganku.flash';

const tokenMeta = document.querySelector('meta[name="lapanganku-api-token"]');
if (tokenMeta?.content) {
    sessionStorage.setItem(tokenKey, tokenMeta.content);
    tokenMeta.remove();
}

const flashMessage = sessionStorage.getItem(flashKey);
if (flashMessage) {
    const flash = document.querySelector('[data-api-flash]');
    if (flash) {
        flash.textContent = flashMessage;
        flash.hidden = false;
    }
    sessionStorage.removeItem(flashKey);
}

function showFeedback(element, message, isError = true) {
    if (!element) {
        return;
    }

    element.textContent = message;
    element.classList.toggle('error', isError);
    element.classList.toggle('success', !isError);
    element.hidden = false;
}

function errorMessage(payload, fallback) {
    const validationMessages = payload?.errors
        ? Object.values(payload.errors).flat().join(' ')
        : '';
    return validationMessages || payload?.message || fallback;
}

async function requestApi(url, { method = 'GET', body } = {}) {
    const token = sessionStorage.getItem(tokenKey);
    if (!token) {
        throw new Error('Sesi API tidak tersedia. Keluar lalu masuk kembali untuk mengaktifkan koneksi API.');
    }

    const headers = {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
    };
    const options = { method, headers };
    if (body instanceof FormData) {
        options.body = body;
    } else if (body !== undefined) {
        headers['Content-Type'] = 'application/json';
        options.body = JSON.stringify(body);
    }

    let response;
    try {
        response = await fetch(url, options);
    } catch {
        throw new Error('Tidak dapat menghubungi API. Periksa server dan konfigurasi CORS.');
    }

    let payload;
    try {
        payload = await response.json();
    } catch {
        throw new Error('API mengirim respons yang tidak dapat dibaca sebagai JSON.');
    }
    if (response.status === 401) {
        sessionStorage.removeItem(tokenKey);
    }
    if (!response.ok) {
        throw new Error(errorMessage(payload, `API gagal dengan status ${response.status}.`));
    }
    return payload;
}

function setFlash(message) {
    sessionStorage.setItem(flashKey, message);
}

function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) {
        node.className = className;
    }
    if (text !== undefined) {
        node.textContent = text;
    }
    return node;
}

function venueImage(venue, className, fallback) {
    if (venue.image_url) {
        const image = element('img', className);
        image.src = venue.image_url;
        image.alt = `Foto ${venue.name}`;
        return image;
    }
    return element('div', fallback.className, fallback.text);
}

function bookingUrl(template, id) {
    return template.replace('__VENUE__', encodeURIComponent(id));
}

function formatCurrency(value) {
    return Number(value || 0).toLocaleString('id-ID');
}

function formatDate(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime())
        ? String(value || '-')
        : date.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

function statusLabel(status) {
    return ({
        available: 'Tersedia',
        limited: 'Terbatas',
        full: 'Penuh',
        pending: 'Menunggu konfirmasi',
        confirmed: 'Dikonfirmasi',
        rejected: 'Ditolak',
        completed: 'Selesai',
    })[status] || status;
}

function createVenueCard(venue, mode, container) {
    if (mode === 'owner-venues') {
        const card = element('article', 'venue-card');
        card.append(venueImage(venue, 'venue-card-image', {
            className: 'venue-mark',
            text: (venue.sport || '?').slice(0, 1).toUpperCase(),
        }));
        const info = element('div', 'venue-info');
        const titleRow = element('div', 'venue-title-row');
        titleRow.append(element('h2', '', venue.name));
        titleRow.append(element('span', `badge ${venue.status}`, statusLabel(venue.status)));
        info.append(titleRow);
        info.append(element('p', '', `${venue.sport} · ${venue.location}`));
        info.append(element('p', 'muted', venue.address));
        info.append(element('strong', 'price', `Rp ${formatCurrency(venue.price)} / jam`));
        card.append(info);

        const actions = element('div', 'actions');
        const showLink = element('a', 'button secondary', 'Detail');
        showLink.href = bookingUrl(container.dataset.showUrl, venue.id);
        const editLink = element('a', 'button secondary', 'Edit');
        editLink.href = bookingUrl(container.dataset.editUrl, venue.id);
        const deleteForm = document.createElement('form');
        deleteForm.method = 'POST';
        deleteForm.dataset.apiDeleteUrl = `/api/venues/${venue.id}`;
        deleteForm.onsubmit = () => window.confirm('Hapus venue ini?');
        const csrf = document.createElement('input');
        csrf.type = 'hidden';
        csrf.name = '_token';
        csrf.value = document.querySelector('meta[name="csrf-token"]')?.content || '';
        const deleteButton = element('button', 'button danger', 'Hapus');
        deleteButton.type = 'submit';
        deleteForm.append(csrf, deleteButton);
        actions.append(showLink, editLink, deleteForm);
        card.append(actions);
        return card;
    }

    if (container.classList.contains('landing-venue-grid')) {
        const card = element('article', 'landing-venue-card');
        const art = element('div', 'venue-art');
        art.append(element('span', '', venue.sport_badge || venue.sport));
        art.append(element('span', `badge ${venue.status}`, statusLabel(venue.status)));
        if (venue.image_url) {
            art.style.backgroundImage = `linear-gradient(#0f172a30, #0f172a30), url("${venue.image_url}")`;
            art.style.backgroundPosition = 'center';
            art.style.backgroundSize = 'cover';
        }
        card.append(art);
        const info = element('div', 'landing-venue-info');
        info.append(element('p', 'venue-location', `${venue.location} · ${venue.address}`));
        info.append(element('h3', '', venue.name));
        info.append(element('p', 'venue-facilities', venue.facilities || 'Informasi fasilitas belum tersedia.'));
        const bottom = element('div', 'landing-venue-bottom');
        bottom.append(element('strong', '', `Rp ${formatCurrency(venue.price)} / jam`));
        bottom.append(element('span', '', `⭐ ${venue.rating || '—'} (${venue.reviews || 0})`));
        info.append(bottom);
        const action = element('a', 'button primary venue-book-button',
            container.dataset.owner === 'true' ? 'Kelola Venue' : 'Cek Slot & Booking');
        action.href = container.dataset.owner === 'true'
            ? container.dataset.ownerVenuesUrl
            : bookingUrl(container.dataset.bookingUrl, venue.id);
        if (container.dataset.owner === 'true') {
            action.className = 'button secondary venue-book-button';
        }
        info.append(action);
        card.append(info);
        return card;
    }

    const card = element('article', 'venue-card');
    card.append(venueImage(venue, 'venue-card-image', {
        className: 'venue-mark',
        text: (venue.sport || '?').slice(0, 1).toUpperCase(),
    }));
    const info = element('div', 'venue-info');
    const titleRow = element('div', 'venue-title-row');
    titleRow.append(element('h2', '', venue.name));
    titleRow.append(element('span', `badge ${venue.status}`, statusLabel(venue.status)));
    info.append(titleRow);
    info.append(element('p', '', `${venue.sport} · ${venue.location}`));
    info.append(element('p', 'muted', venue.address));
    info.append(element('strong', 'price', `Rp ${formatCurrency(venue.price)} / jam`));
    card.append(info);
    const actions = element('div', 'actions');
    const bookingLink = element('a', 'button primary', 'Cek Slot & Booking');
    bookingLink.href = bookingUrl(container.dataset.bookingUrl, venue.id);
    actions.append(bookingLink);
    card.append(actions);
    return card;
}

function visibleVenues(venues) {
    const params = new URLSearchParams(window.location.search);
    const sport = params.get('sport');
    const location = (params.get('location') || '').toLocaleLowerCase('id-ID');
    return venues.filter((venue) => {
        const matchesSport = !sport || sport === 'all'
            || (venue.sport || '').toLocaleLowerCase('id-ID').includes(sport);
        const matchesLocation = !location
            || `${venue.name} ${venue.location}`.toLocaleLowerCase('id-ID').includes(location);
        return matchesSport && matchesLocation;
    });
}

function renderVenues(container, venues) {
    const mode = container.dataset.apiList;
    const displayed = mode === 'venues' ? visibleVenues(venues) : venues;
    container.replaceChildren();
    if (displayed.length === 0) {
        const empty = mode === 'owner-venues'
            ? 'Belum ada venue. Tambahkan venue pertama untuk mulai mengelola lapangan.'
            : 'Belum ada venue yang cocok dengan pencarian ini.';
        container.append(element('div', 'empty-state', empty));
        return;
    }
    displayed.forEach((venue) => container.append(createVenueCard(venue, mode, container)));
}

function renderPlayerBookings(container, bookings) {
    container.querySelectorAll('.booking-row, .empty-state').forEach((node) => node.remove());
    if (bookings.length === 0) {
        container.append(element('div', 'empty-state', 'Belum ada riwayat booking untuk akun ini.'));
        return;
    }

    bookings.forEach((booking) => {
        const row = element('article', 'booking-row');
        const detail = document.createElement('div');
        detail.append(element('strong', '', booking.venue_name));
        detail.append(element('p', 'muted', `${formatDate(booking.booking_date)} · ${(booking.slots || []).join(', ')}`));
        detail.append(element('p', 'muted', `${booking.player_name} · ${booking.player_phone}`));
        detail.append(element('p', 'price', `Rp ${formatCurrency(booking.total_price)} · ${booking.payment_method || 'Bayar di Tempat (COD)'}`));
        const status = element('div', 'booking-row-status');
        status.append(element('span', `badge ${booking.status}`, statusLabel(booking.status)));
        status.append(element('small', '', `Booking #${booking.id}`));
        row.append(detail, status);
        container.append(row);
    });
}

function renderOwnerBookings(container, bookings) {
    container.querySelectorAll('.owner-booking-card, .empty-state').forEach((node) => node.remove());
    if (bookings.length === 0) {
        container.append(element('div', 'empty-state', 'Belum ada booking yang masuk.'));
        return;
    }

    bookings.forEach((booking) => {
        const card = element('article', 'owner-booking-card');
        const heading = element('div', 'owner-booking-heading');
        const player = document.createElement('div');
        player.append(element('span', 'booking-id', `Booking #${booking.id}`));
        player.append(element('h3', '', booking.player_name));
        player.append(element('p', 'muted', booking.player_phone));
        heading.append(player, element('span', `badge ${booking.status}`, statusLabel(booking.status)));
        card.append(heading);

        const details = element('div', 'owner-booking-details');
        [
            ['Venue', booking.venue_name],
            ['Olahraga', booking.sport],
            ['Tanggal main', formatDate(booking.booking_date)],
            ['Slot jam', (booking.slots || []).join(', ')],
            ['Total pembayaran', `Rp ${formatCurrency(booking.total_price)}`],
            ['Metode', booking.payment_method || 'Bayar di Tempat (COD)'],
        ].forEach(([label, value]) => {
            const item = document.createElement('div');
            item.append(element('span', '', label), element('strong', '', String(value || '-')));
            details.append(item);
        });
        card.append(details);

        if (booking.status === 'pending') {
            const actions = element('div', 'owner-booking-actions');
            [
                ['confirmed', '✓ Terima Booking', 'button primary'],
                ['rejected', '✕ Tolak', 'button danger'],
            ].forEach(([status, label, className]) => {
                const form = document.createElement('form');
                form.method = 'POST';
                form.dataset.apiStatusUrl = `/api/bookings/${booking.id}`;
                const input = document.createElement('input');
                input.type = 'hidden';
                input.name = 'status';
                input.value = status;
                const button = element('button', className, label);
                button.type = 'submit';
                form.append(input, button);
                actions.append(form);
            });
            card.append(actions);
        } else {
            card.append(element('p', 'muted booking-processed', 'Booking telah diproses.'));
        }
        container.append(card);
    });
}

async function loadApiLists() {
    if (!sessionStorage.getItem(tokenKey)) {
        return;
    }

    const venueLists = [...document.querySelectorAll('[data-api-list="venues"], [data-api-list="owner-venues"]')];
    const bookingLists = [...document.querySelectorAll('[data-api-list="player-bookings"], [data-api-list="owner-bookings"]')];
    const feedback = document.querySelector('[data-api-flash]');
    try {
        if (venueLists.length > 0) {
            const response = await requestApi('/api/venues');
            venueLists.forEach((container) => renderVenues(container, response.data));
        }
        if (bookingLists.length > 0) {
            const response = await requestApi('/api/bookings');
            bookingLists.forEach((container) => {
                if (container.dataset.apiList === 'owner-bookings') {
                    renderOwnerBookings(container, response.data);
                } else {
                    renderPlayerBookings(container, response.data);
                }
            });
        }
    } catch (error) {
        showFeedback(feedback, error.message);
    }
}

document.querySelectorAll('[data-api-login]').forEach((form) => {
    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        const feedback = form.querySelector('[data-api-feedback]');
        const button = form.querySelector('button[type="submit"]');
        button.disabled = true;
        try {
            const response = await fetch('/api/login', {
                method: 'POST',
                headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    email: form.elements.email.value,
                    password: form.elements.password.value,
                }),
            });
            let payload;
            try {
                payload = await response.json();
            } catch {
                throw new Error('API login mengirim respons yang tidak dapat dibaca sebagai JSON.');
            }
            if (!response.ok) {
                throw new Error(errorMessage(payload, `Login API gagal dengan status ${response.status}.`));
            }
            sessionStorage.setItem(tokenKey, payload.access_token);
            HTMLFormElement.prototype.submit.call(form);
        } catch (error) {
            showFeedback(feedback, error.message);
            button.disabled = false;
        }
    });
});

document.querySelectorAll('[data-api-form="venue"]').forEach((form) => {
    form.addEventListener('submit', async (event) => {
        if (!sessionStorage.getItem(tokenKey)) {
            return;
        }
        event.preventDefault();
        const feedback = form.querySelector('[data-api-feedback]');
        const button = form.querySelector('button[type="submit"]');
        button.disabled = true;
        try {
            const payload = new FormData(form);
            if (form.elements.image.files.length === 0) {
                payload.delete('image');
            }
            const response = await requestApi(form.dataset.apiUrl, { method: 'POST', body: payload });
            setFlash(`Venue "${response.data.name}" berhasil disimpan melalui API.`);
            window.location.assign(form.dataset.apiSuccessUrl);
        } catch (error) {
            showFeedback(feedback, error.message);
            button.disabled = false;
        }
    });
});

document.querySelectorAll('[data-api-form="booking"]').forEach((form) => {
    form.addEventListener('submit', async (event) => {
        if (!sessionStorage.getItem(tokenKey)) {
            return;
        }
        event.preventDefault();
        const feedback = form.querySelector('[data-api-feedback]');
        const button = form.querySelector('button[type="submit"]');
        button.disabled = true;
        const formData = new FormData(form);
        try {
            const response = await requestApi(form.dataset.apiUrl, {
                method: 'POST',
                body: {
                    venue_id: formData.get('venue_id'),
                    player_name: formData.get('player_name'),
                    player_phone: formData.get('player_phone'),
                    booking_date: formData.get('booking_date'),
                    slots: formData.getAll('slots[]'),
                },
            });
            setFlash(`Booking ${response.data.venue_name} berhasil dibuat dan menunggu konfirmasi.`);
            window.location.assign(form.dataset.apiSuccessUrl);
        } catch (error) {
            showFeedback(feedback, error.message);
            button.disabled = false;
        }
    });
});

document.addEventListener('submit', async (event) => {
    const deleteForm = event.target.closest('[data-api-delete-url]');
    const statusForm = event.target.closest('[data-api-status-url]');
    if (!sessionStorage.getItem(tokenKey) || (!deleteForm && !statusForm)) {
        return;
    }
    event.preventDefault();

    try {
        if (deleteForm) {
            await requestApi(deleteForm.dataset.apiDeleteUrl, { method: 'DELETE' });
            setFlash('Venue berhasil dihapus melalui API.');
            window.location.reload();
            return;
        }

        const status = new FormData(statusForm).get('status');
        await requestApi(statusForm.dataset.apiStatusUrl, { method: 'PATCH', body: { status } });
        setFlash(`Status booking berhasil diperbarui menjadi "${statusLabel(status)}".`);
        window.location.reload();
    } catch (error) {
        const feedback = document.querySelector('[data-api-flash]');
        showFeedback(feedback, error.message);
    }
});

document.querySelectorAll('form[action$="/logout"]').forEach((form) => {
    form.addEventListener('submit', () => sessionStorage.removeItem(tokenKey));
});

loadApiLists();
