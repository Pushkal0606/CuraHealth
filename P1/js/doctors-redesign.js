/**
 * CuraHealth - Doctors Page Redesign Logic
 * Hydrates standard database doctors with rich visual content (Avatars, Stats, Coords)
 * Manages Filters, Map/Grid Toggles, and the Booking Modal hitting the real /api/appointments
 */

document.addEventListener("DOMContentLoaded", () => {
    // Prevent execution if not on doctors page
    if (!document.getElementById("gridView")) return;

    const API_BASE_URL = "http://localhost:5000/api";

    const slotLabelToMinutes = (slotLabel) => {
        const match = (slotLabel || "").trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
        if (!match) return null;

        let hours = parseInt(match[1], 10);
        const minutes = parseInt(match[2], 10);
        const meridiem = match[3].toUpperCase();

        if (meridiem === "PM" && hours !== 12) hours += 12;
        if (meridiem === "AM" && hours === 12) hours = 0;
        return (hours * 60) + minutes;
    };

    const findRecommendedSlotLabel = (slotLabels, selectedDateValue) => {
        if (!Array.isArray(slotLabels) || !slotLabels.length || !selectedDateValue) return null;

        const now = new Date();
        const selectedDate = new Date(`${selectedDateValue}T00:00:00`);
        const isToday = now.getFullYear() === selectedDate.getFullYear()
            && now.getMonth() === selectedDate.getMonth()
            && now.getDate() === selectedDate.getDate();

        if (!isToday) return slotLabels[0];

        const minMinutes = now.getHours() * 60 + now.getMinutes() + 30;
        return slotLabels.find((slot) => {
            const slotMinutes = slotLabelToMinutes(slot);
            return slotMinutes !== null && slotMinutes >= minMinutes;
        }) || null;
    };

    const getWeekDays = (startDate) => {
        const days = [];
        const startOfWeek = new Date(startDate);
        const day = startOfWeek.getDay();
        const diff = startOfWeek.getDate() - day + (day === 0 ? -6 : 1);
        startOfWeek.setDate(diff);
        startOfWeek.setHours(0, 0, 0, 0);

        for (let i = 0; i < 6; i += 1) {
            const nextDay = new Date(startOfWeek);
            nextDay.setDate(startOfWeek.getDate() + i);
            days.push(nextDay);
        }
        return days;
    };

    const toISODate = (value) => {
        const d = new Date(value);
        d.setHours(0, 0, 0, 0);
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, "0");
        const day = String(d.getDate()).padStart(2, "0");
        return `${year}-${month}-${day}`;
    };

    // =====================================
    // 1. STATE & DOM ELEMENTS
    // =====================================
    let allDoctors = [];
    let filteredDoctors = [];

    // Filters
    let activeSpecialty = "All";
    let activeAvailability = "All";
    let activeCity = "All Cities";
    let activeSearch = "";
    let activeSort = "topRated";
    let activeView = "grid"; // 'grid' | 'map'

    // DOM Elements - Filters
    const searchInput = document.getElementById("searchInput");
    const citySelect = document.getElementById("citySelect");
    const specialtyChips = document.querySelectorAll("#specialtyContainer .chip:not(.clear-btn)");
    const clearSpecialtyBtn = document.getElementById("clearSpecialty");
    const btnAvailAll = document.getElementById("availAll");
    const btnAvailToday = document.getElementById("availToday");
    const btnAvailBusy = document.getElementById("availBusy");
    const sortSelect = document.getElementById("sortSelect");

    // DOM Elements - Views
    const gridView = document.getElementById("gridView");
    const mapView = document.getElementById("mapView");
    const toggleGrid = document.getElementById("toggleGrid");
    const toggleMap = document.getElementById("toggleMap");
    const mapPanel = document.getElementById("mapPanel");
    const doctorMapEl = document.getElementById("doctorMap");
    const mapListContainer = document.getElementById("mapListContainer");
    const resultCount = document.getElementById("resultCount");
    const emptyState = document.getElementById("emptyState");

    // DOM Elements - Modal
    const bookingModal = document.getElementById("bookingModal");
    const closeModal = document.getElementById("closeModal");
    const modalFormSection = document.getElementById("modalFormSection");
    const modalSuccessSection = document.getElementById("modalSuccessSection");
    const confirmBookingBtn = document.getElementById("confirmBookingBtn");
    let realMap = null;
    let mapMarkersLayer = null;

    // =====================================
    // 2. DATA HYDRATION (Static visual data mapped to DB doctors)
    // =====================================
    const visualDataBank = [
        { rating: 4.9, reviews: 128, exp: '8y', patients: '1.2k', availability: 'available', slots: ['9:00 AM', '10:30 AM', '2:00 PM', '4:30 PM'], mapX: '20%', mapY: '30%', bg: '#e8f7f3', text: '#0a8a70' },
        { rating: 4.7, reviews: 96, exp: '6y', patients: '980', availability: 'available', slots: ['8:30 AM', '11:00 AM', '3:30 PM'], mapX: '60%', mapY: '45%', bg: '#fff4f2', text: '#e85d3a' },
        { rating: 4.8, reviews: 214, exp: '12y', patients: '3.2k', availability: 'available', slots: ['9:30 AM', '1:00 PM', '3:00 PM', '5:00 PM'], mapX: '40%', mapY: '70%', bg: '#f0f4ff', text: '#4a6fa5' },
        { rating: 4.6, reviews: 74, exp: '10y', patients: '860', availability: 'busy', slots: ['10:00 AM', '4:00 PM'], mapX: '80%', mapY: '25%', bg: '#f5f0ff', text: '#7c4dcc' },
        { rating: 5.0, reviews: 189, exp: '9y', patients: '2.1k', availability: 'available', slots: ['8:00 AM', '10:00 AM', '12:00 PM', '2:30 PM'], mapX: '15%', mapY: '80%', bg: '#fffbe8', text: '#b45309' },
        { rating: 4.5, reviews: 62, exp: '15y', patients: '1.4k', availability: 'busy', slots: ['11:30 AM', '3:00 PM'], mapX: '70%', mapY: '85%', bg: '#f0fdf4', text: '#15803d' },
        { rating: 4.8, reviews: 103, exp: '11y', patients: '1.7k', availability: 'available', slots: ['9:00 AM', '11:00 AM', '2:00 PM'], mapX: '50%', mapY: '15%', bg: '#e8f7f3', text: '#0a8a70' },
        { rating: 4.4, reviews: 45, exp: '5y', patients: '620', availability: 'available', slots: ['10:30 AM', '12:30 PM', '4:30 PM'], mapX: '85%', mapY: '60%', bg: '#fff4f2', text: '#e85d3a' }
    ];

    const generateInitials = (name) => {
        return name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
    };

    const cityCoordinates = {
        "bangalore": [12.9716, 77.5946],
        "bengaluru": [12.9716, 77.5946],
        "hyderabad": [17.3850, 78.4867],
        "chennai": [13.0827, 80.2707],
        "vijayawada": [16.5062, 80.6480],
        "mumbai": [19.0760, 72.8777],
        "delhi": [28.6139, 77.2090],
        "bilaspur": [22.0797, 82.1409]
    };
    const geocodeCache = new Map();

    const geocodeQueryCoordinates = async (queryValue) => {
        const normalizedQuery = String(queryValue || "").trim().toLowerCase();
        if (!normalizedQuery) return null;

        if (cityCoordinates[normalizedQuery]) {
            return cityCoordinates[normalizedQuery];
        }
        if (geocodeCache.has(normalizedQuery)) {
            return geocodeCache.get(normalizedQuery);
        }

        try {
            const query = encodeURIComponent(queryValue);
            const response = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${query}`);
            if (!response.ok) {
                geocodeCache.set(normalizedQuery, null);
                return null;
            }

            const results = await response.json();
            if (!Array.isArray(results) || !results.length) {
                geocodeCache.set(normalizedQuery, null);
                return null;
            }

            const lat = Number(results[0].lat);
            const lng = Number(results[0].lon);
            if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
                geocodeCache.set(normalizedQuery, null);
                return null;
            }

            const coords = [lat, lng];
            geocodeCache.set(normalizedQuery, coords);
            return coords;
        } catch (error) {
            console.warn("Location geocoding failed:", queryValue, error);
            geocodeCache.set(normalizedQuery, null);
            return null;
        }
    };

    const getDoctorLocationLabel = (doctor) => {
        const clinicAddress = String(doctor.clinic_address || "").trim();
        const city = String(doctor.city || "").trim();
        if (clinicAddress && city) return `${clinicAddress}, ${city}`;
        if (clinicAddress) return clinicAddress;
        if (city) return city;
        return "Location unavailable";
    };

    const resolveMissingDoctorCoordinates = async (doctors) => {
        if (!Array.isArray(doctors) || !doctors.length) return;

        const doctorsWithoutCoords = doctors.filter((doc) => !doc.coords && (doc.city || doc.clinic_address));
        if (!doctorsWithoutCoords.length) return;

        const pendingLocationQueries = [...new Set(doctorsWithoutCoords
            .map((doc) => {
                const address = String(doc.clinic_address || "").trim();
                const city = String(doc.city || "").trim();
                return address ? `${address}, ${city || "India"}` : `${city}, India`;
            })
            .filter(Boolean))];
        if (!pendingLocationQueries.length) return;

        await Promise.all(pendingLocationQueries.map((queryValue) => geocodeQueryCoordinates(queryValue)));

        let updatedCount = 0;
        doctorsWithoutCoords.forEach((doc) => {
            const coords = getDoctorCoordinates(doc);
            if (coords) {
                doc.coords = coords;
                updatedCount += 1;
            }
        });

        if (updatedCount > 0) {
            applyFilters();
        }
    };

    const getDoctorCoordinates = (doctor) => {
        const lat = Number(doctor.latitude);
        const lng = Number(doctor.longitude);
        if (Number.isFinite(lat) && Number.isFinite(lng)) {
            return [lat, lng];
        }

        const address = String(doctor.clinic_address || "").trim();
        const city = String(doctor.city || "").trim();
        if (address) {
            const addressCacheKey = `${address}, ${city || "India"}`.toLowerCase();
            if (geocodeCache.has(addressCacheKey)) {
                return geocodeCache.get(addressCacheKey);
            }
        }

        const cityQueryKey = city ? `${city}, India`.toLowerCase() : "";
        if (cityQueryKey && geocodeCache.has(cityQueryKey)) {
            return geocodeCache.get(cityQueryKey);
        }

        const cityKey = city.toLowerCase();
        return cityCoordinates[cityKey] || null;
    };

    const hydrateDoctor = (dbDoctor, index) => {
        // Cycle through visual data bank safely
        const vData = visualDataBank[index % visualDataBank.length];
        return {
            ...dbDoctor,
            initials: generateInitials(dbDoctor.name),
            coords: getDoctorCoordinates(dbDoctor),
            ...vData
        };
    };

    const ensureMap = () => {
        if (!doctorMapEl || typeof L === "undefined") return false;
        if (realMap) return true;

        realMap = L.map(doctorMapEl).setView([20.5937, 78.9629], 5);

        L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
            attribution: "&copy; OpenStreetMap contributors",
            maxZoom: 19
        }).addTo(realMap);

        mapMarkersLayer = L.layerGroup().addTo(realMap);
        return true;
    };

    // =====================================
    // 3. FETCH DOCTORS FROM DB
    // =====================================
    const loadDoctors = async () => {
        try {
            const res = await fetch(`${API_BASE_URL}/doctors`);
            const dbData = await res.json();

            // Map DB array to enriched array
            allDoctors = dbData.map((doc, idx) => hydrateDoctor(doc, idx));
            applyFilters(); // Initial render
            resolveMissingDoctorCoordinates(allDoctors);

        } catch (err) {
            console.error("Failed to load doctors:", err);
            gridView.innerHTML = "<p style='grid-column: 1/-1; text-align: center; color: red;'>Server Error. Ensure backend is running.</p>";
        }
    };

    // =====================================
    // 4. RENDERING VIEWS
    // =====================================

    // --- Render Grid ---
    const renderGrid = (doctors) => {
        gridView.innerHTML = "";

        doctors.forEach(doc => {
            const availDotClass = doc.availability === 'available' ? 'available' : 'busy';

            // Slots HTML
            let slotsHtml = doc.slots.slice(0, 3).map(time => `<div class="modal-slot" style="font-size: 0.75rem;">${time}</div>`).join('');
            if (doc.slots.length > 3) {
                slotsHtml += `<div style="font-size: 0.8rem; color: var(--primary); font-weight: 500; display: flex; align-items: center;">+${doc.slots.length - 3} more</div>`;
            }

            const card = document.createElement("div");
            card.className = "doctor-card-rich";
            card.innerHTML = `
                <div class="doc-avail-dot ${availDotClass}"></div>
                <div class="doc-card-top">
                    <div style="width: 56px; height: 56px; border-radius: 50%; background: ${doc.bg}; color: ${doc.text}; display: flex; align-items: center; justify-content: center; font-size: 1.2rem; font-weight: 600; font-family: 'Fraunces'; flex-shrink: 0;">${doc.initials}</div>
                    <div style="overflow: hidden;">
                        <div style="font-weight: 600; font-size: 1rem; color: var(--text-primary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">Dr. ${doc.name}</div>
                        <div style="font-weight: 500; font-size: 0.78rem; color: var(--primary); margin: 2px 0;">${doc.specialty}</div>
                        <div style="font-size: 0.76rem; color: var(--text-secondary);">📍 ${getDoctorLocationLabel(doc)}</div>
                    </div>
                </div>
                
                <div class="doc-card-stats">
                    <div class="doc-stat">
                        <div class="doc-stat-val" style="color: var(--rating);">★ ${doc.rating} <span style="font-size: 0.7rem; font-weight: 400; color: var(--text-secondary);">(${doc.reviews})</span></div>
                        <div class="doc-stat-lbl">Rating</div>
                    </div>
                    <div class="doc-stat">
                        <div class="doc-stat-val">${doc.exp}</div>
                        <div class="doc-stat-lbl">Experience</div>
                    </div>
                    <div class="doc-stat">
                        <div class="doc-stat-val">${doc.patients}</div>
                        <div class="doc-stat-lbl">Patients</div>
                    </div>
                </div>

                <div class="doc-card-avail">
                    <div style="font-size: 0.65rem; font-weight: 700; color: var(--text-secondary); letter-spacing: 0.5px; margin-bottom: 0.6rem;">TODAY'S SLOTS</div>
                    <div style="display: flex; gap: 0.4rem;">
                        ${slotsHtml}
                    </div>
                </div>

                <div class="doc-card-footer">
                    <button class="btn primary book-trigger" data-id="${doc.id}" style="width: 100%; border-radius: 12px; font-weight: 600; padding: 0.8rem;">Book Appointment</button>
                </div>
            `;
            gridView.appendChild(card);
        });

        attachBookingListeners();
    };

    // --- Render Map ---
    const renderMap = (doctors) => {
        mapListContainer.innerHTML = "";

        const mapReady = ensureMap();
        if (mapReady && mapMarkersLayer) {
            mapMarkersLayer.clearLayers();
        }

        const bounds = [];

        doctors.forEach((doc) => {
            const listItem = document.createElement("div");
            listItem.className = "map-list-item";
            listItem.dataset.id = doc.id;
            listItem.innerHTML = `
                <div style="width: 44px; height: 44px; border-radius: 50%; background: ${doc.bg}; color: ${doc.text}; display: flex; align-items: center; justify-content: center; font-weight: 600; font-size: 0.9rem; flex-shrink: 0;">${doc.initials}</div>
                <div style="flex: 1;">
                    <div style="font-weight: 600; font-size: 0.88rem; color: var(--text-primary);">Dr. ${doc.name}</div>
                    <div style="font-size: 0.75rem; color: var(--primary); font-weight: 500;">${doc.specialty}</div>
                    <div style="font-size: 0.7rem; color: var(--text-secondary); margin-top: 2px;">Rating ${doc.rating} | ${getDoctorLocationLabel(doc)} | ${doc.exp}</div>
                </div>
                <button class="btn primary book-trigger" data-id="${doc.id}" style="padding: 6px 14px; font-size: 0.8rem; border-radius: 8px;">Book</button>
            `;
            mapListContainer.appendChild(listItem);

            if (!mapReady || !doc.coords) return;

            bounds.push(doc.coords);
            const marker = L.marker(doc.coords).addTo(mapMarkersLayer);
            marker.bindPopup(`<strong>Dr. ${doc.name}</strong><br>${doc.specialty}<br>${getDoctorLocationLabel(doc)}`);

            const setActive = (active) => {
                listItem.classList.toggle("selected", active);
            };

            marker.on("mouseover", () => {
                setActive(true);
                marker.openPopup();
            });
            marker.on("mouseout", () => {
                setActive(false);
                marker.closePopup();
            });
            marker.on("click", () => {
                listItem.scrollIntoView({ behavior: "smooth", block: "nearest" });
            });

            listItem.addEventListener("mouseenter", () => {
                setActive(true);
                marker.openPopup();
            });
            listItem.addEventListener("mouseleave", () => {
                setActive(false);
                marker.closePopup();
            });
        });

        if (mapReady && realMap) {
            if (bounds.length) {
                realMap.fitBounds(bounds, { padding: [36, 36], maxZoom: 12 });
            } else {
                realMap.setView([20.5937, 78.9629], 5);
            }
            setTimeout(() => realMap.invalidateSize(), 80);
        }

        attachBookingListeners();
    };

    // =====================================
    // 5. FILTERING & SORTING LOGIC
    // =====================================
    const applyFilters = () => {
        filteredDoctors = allDoctors.filter(doc => {
            // 1. Search Query (Name or Specialty)
            const query = activeSearch.toLowerCase();
            const matchesSearch = query === "" ||
                doc.name.toLowerCase().includes(query) ||
                doc.specialty.toLowerCase().includes(query);

            // 2. City
            const matchesCity = activeCity === "All Cities" || (doc.city && doc.city.toLowerCase() === activeCity.toLowerCase());

            // 3. Specialty Chip
            const matchesSpecialty = activeSpecialty === "All" || doc.specialty === activeSpecialty;

            // 4. Availability Chip
            let matchesAvail = true;
            if (activeAvailability === "Available Today") matchesAvail = doc.availability === 'available';
            if (activeAvailability === "Limited Slots") matchesAvail = doc.availability === 'busy';

            return matchesSearch && matchesCity && matchesSpecialty && matchesAvail;
        });

        // Sorting
        if (activeSort === "topRated") {
            filteredDoctors.sort((a, b) => b.rating - a.rating);
        } else if (activeSort === "experience") {
            // lazy parse "10y" -> 10
            filteredDoctors.sort((a, b) => parseInt(b.exp) - parseInt(a.exp));
        } else if (activeSort === "name") {
            filteredDoctors.sort((a, b) => a.name.localeCompare(b.name));
        }

        // Update UI Count
        resultCount.innerText = filteredDoctors.length;

        // Show/Hide Empty State
        if (filteredDoctors.length === 0) {
            gridView.style.display = "none";
            mapView.style.display = "none";
            emptyState.style.display = "block";
        } else {
            emptyState.style.display = "none";
            if (activeView === "grid") {
                gridView.style.display = "grid";
                mapView.style.display = "none";
                renderGrid(filteredDoctors);
            } else {
                gridView.style.display = "none";
                mapView.style.display = "grid";
                renderMap(filteredDoctors);
                if (realMap) {
                    setTimeout(() => realMap.invalidateSize(), 80);
                }
            }
        }
    };

    // --- Listeners for Filters ---
    searchInput.addEventListener("input", (e) => {
        activeSearch = e.target.value;
        applyFilters();
    });

    citySelect.addEventListener("change", (e) => {
        activeCity = e.target.value;
        applyFilters();
    });

    sortSelect.addEventListener("change", (e) => {
        activeSort = e.target.value;
        applyFilters();
    });

    // Specialty Chips
    specialtyChips.forEach(chip => {
        chip.addEventListener("click", (e) => {
            specialtyChips.forEach(c => c.classList.remove("active"));
            e.target.classList.add("active");
            activeSpecialty = e.target.dataset.filter;

            // Show/Hide Clear button
            clearSpecialtyBtn.style.display = (activeSpecialty === "All") ? "none" : "block";
            applyFilters();
        });
    });

    clearSpecialtyBtn.addEventListener("click", () => {
        specialtyChips.forEach(c => c.classList.remove("active"));
        document.querySelector("#specialtyContainer .chip[data-filter='All']").classList.add("active");
        activeSpecialty = "All";
        clearSpecialtyBtn.style.display = "none";
        applyFilters();
    });

    // Availability Chips
    [btnAvailAll, btnAvailToday, btnAvailBusy].forEach(btn => {
        btn.addEventListener("click", (e) => {
            [btnAvailAll, btnAvailToday, btnAvailBusy].forEach(b => b.classList.remove("active"));
            e.target.classList.add("active");
            activeAvailability = e.target.innerText.replace("🟢 ", "").replace("🟡 ", "").trim();
            applyFilters();
        });
    });

    // View Toggles
    toggleGrid.addEventListener("click", () => {
        activeView = "grid";
        toggleGrid.classList.add("active");
        toggleMap.classList.remove("active");
        applyFilters();
    });
    toggleMap.addEventListener("click", () => {
        activeView = "map";
        toggleMap.classList.add("active");
        toggleGrid.classList.remove("active");
        applyFilters();
    });

    // =====================================
    // 6. BOOKING MODAL LOGIC (Ties back to DB & main.js API logic)
    // =====================================
    const attachBookingListeners = () => {
        document.querySelectorAll(".book-trigger").forEach(btn => {
            btn.addEventListener("click", (e) => {
                const docId = parseInt(e.target.dataset.id);
                openBookingModal(docId);
            });
        });
    };

    const openBookingModal = (docId) => {
        const doc = allDoctors.find(d => d.id === docId);
        if (!doc) return;

        // Reset UI
        modalSuccessSection.style.display = "none";
        modalFormSection.style.display = "block";
        const modalDateInput = document.getElementById("modalDate");
        const schedulerWeekGrid = document.getElementById("schedulerWeekGrid");
        const schedulerMonthLabel = document.getElementById("schedulerMonthLabel");
        const schedulerPrevWeek = document.getElementById("schedulerPrevWeek");
        const schedulerNextWeek = document.getElementById("schedulerNextWeek");
        const schedulerTimezoneLabel = document.getElementById("schedulerTimezoneLabel");

        const today = new Date();
        today.setHours(0, 0, 0, 0);
        modalDateInput.value = toISODate(today);
        modalDateInput.min = toISODate(today);

        let schedulerAnchorDate = new Date(today);
        let schedulerSelectedDate = new Date(today);

        const getTimeZoneLabel = () => {
            const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "Local timezone";
            const offsetMinutes = -new Date().getTimezoneOffset();
            const sign = offsetMinutes >= 0 ? "+" : "-";
            const hours = String(Math.floor(Math.abs(offsetMinutes) / 60)).padStart(2, "0");
            const minutes = String(Math.abs(offsetMinutes) % 60).padStart(2, "0");
            return `${tz} (GMT ${sign}${hours}:${minutes})`;
        };

        // Hydrate Modal with Doc Data
        document.getElementById("modalDocSubtitle").innerText = doc.specialty;
        document.getElementById("modalDocId").value = doc.id;

        const avatar = document.getElementById("modalAvatar");
        avatar.innerText = doc.initials;
        avatar.style.background = doc.bg;
        avatar.style.color = doc.text;

        document.getElementById("modalDocName").innerText = `Dr. ${doc.name}`;
        document.getElementById("modalDocLoc").innerText = `📍 ${getDoctorLocationLabel(doc)}`;

        if (schedulerTimezoneLabel) {
            schedulerTimezoneLabel.innerText = getTimeZoneLabel();
        }

        // Hydrate Slots Grid
        const slotGrid = document.getElementById("modalSlotGrid");
        const renderSlots = () => {
            slotGrid.innerHTML = doc.slots
                .map((s) => `<button type="button" class="modal-slot scheduler-slot">${s}</button>`)
                .join("");
        };
        renderSlots();

        let recommendationHint = document.getElementById("modalRecommendationHint");
        if (!recommendationHint) {
            recommendationHint = document.createElement("div");
            recommendationHint.id = "modalRecommendationHint";
            recommendationHint.style.marginTop = "0.6rem";
            recommendationHint.style.fontSize = "0.82rem";
            recommendationHint.style.color = "var(--text-secondary)";
            slotGrid.parentElement.appendChild(recommendationHint);
        }

        const renderWeek = () => {
            if (!schedulerWeekGrid) return;
            const weekDays = getWeekDays(schedulerAnchorDate);
            schedulerWeekGrid.innerHTML = weekDays.map((day) => {
                const dayIso = toISODate(day);
                const isSelected = dayIso === toISODate(schedulerSelectedDate);
                const isPast = day < today;
                return `
                    <button type="button" class="scheduler-day ${isSelected ? "is-selected" : ""} ${isPast ? "is-disabled" : ""}" data-date="${dayIso}">
                        <span class="scheduler-day-name">${day.toLocaleDateString("en-US", { weekday: "short" })}</span>
                        <span class="scheduler-day-date">${day.getDate()}</span>
                    </button>
                `;
            }).join("");

            schedulerWeekGrid.querySelectorAll(".scheduler-day:not(.is-disabled)").forEach((btn) => {
                btn.addEventListener("click", () => {
                    schedulerSelectedDate = new Date(`${btn.dataset.date}T00:00:00`);
                    modalDateInput.value = btn.dataset.date;
                    renderWeek();
                    updateModalSlotRecommendation();
                });
            });

            if (schedulerMonthLabel) {
                schedulerMonthLabel.innerText = schedulerSelectedDate.toLocaleDateString("en-US", {
                    month: "long",
                    year: "numeric",
                });
            }
        };

        const updateModalSlotRecommendation = () => {
            const slotDivs = Array.from(slotGrid.querySelectorAll(".modal-slot"));
            const slotLabels = slotDivs.map((slot) => slot.innerText.trim());
            const recommended = findRecommendedSlotLabel(slotLabels, modalDateInput.value);

            slotDivs.forEach((slotDiv) => slotDiv.classList.remove("recommended-slot"));

            if (!recommended) {
                recommendationHint.innerText = "No future slot is left for this date. Choose another date.";
                return;
            }

            recommendationHint.innerText = `Recommended slot: ${recommended}`;
            const recommendedDiv = slotDivs.find((slotDiv) => slotDiv.innerText.trim() === recommended);
            if (recommendedDiv) {
                recommendedDiv.classList.add("recommended-slot");
                slotDivs.forEach((d) => d.classList.remove("selected"));
                recommendedDiv.classList.add("selected");
            }
        };

        const attachSlotListeners = () => {
            const slotDivs = slotGrid.querySelectorAll(".modal-slot");
            slotDivs.forEach((sDiv) => {
                sDiv.addEventListener("click", () => {
                    slotDivs.forEach((d) => d.classList.remove("selected"));
                    sDiv.classList.add("selected");
                });
            });
        };

        if (schedulerPrevWeek) {
            schedulerPrevWeek.onclick = () => {
                schedulerAnchorDate.setDate(schedulerAnchorDate.getDate() - 7);
                renderWeek();
            };
        }

        if (schedulerNextWeek) {
            schedulerNextWeek.onclick = () => {
                schedulerAnchorDate.setDate(schedulerAnchorDate.getDate() + 7);
                renderWeek();
            };
        }

        attachSlotListeners();
        renderWeek();
        updateModalSlotRecommendation();

        bookingModal.style.display = "flex";
    };

    closeModal.addEventListener("click", () => { bookingModal.style.display = "none"; });
    bookingModal.addEventListener("click", (e) => {
        if (e.target === bookingModal) bookingModal.style.display = "none";
    });

    // Handle DB Submission
    confirmBookingBtn.addEventListener("click", async () => {
        const user = JSON.parse(localStorage.getItem("user"));
        if (!user) {
            alert("Please login first to book an appointment.");
            window.location.href = "login.html";
            return;
        }

        const date = document.getElementById("modalDate").value;
        const selectedSlot = document.querySelector("#modalSlotGrid .modal-slot.selected");
        const docId = document.getElementById("modalDocId").value;
        const docName = document.getElementById("modalDocName").innerText;

        if (!date) return alert("Please select a date");
        if (!selectedSlot) return alert("Please select a time slot");

        const time = selectedSlot.innerText;

        confirmBookingBtn.innerText = "Booking...";

        try {
            // Reusing the exact DB endpoint logic from original main.js
            const response = await fetch(`${API_BASE_URL}/appointments`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    user_id: user.id,
                    doctor_id: docId,
                    date: date,
                    time: time
                })
            });

            if (response.ok) {
                // Show Success State
                modalFormSection.style.display = "none";
                document.getElementById("successMessage").innerHTML = `Your appointment with <strong>${docName}</strong> is confirmed for <strong>${new Date(date).toLocaleDateString()}</strong> at <strong>${time}</strong>.`;
                modalSuccessSection.style.display = "block";

                // Auto close
                setTimeout(() => {
                    bookingModal.style.display = "none";
                    confirmBookingBtn.innerText = "Confirm Appointment →";
                }, 3500);

            } else {
                const data = await response.json();
                alert(data.message || "Failed to book appointment");
                confirmBookingBtn.innerText = "Confirm Appointment →";
            }
        } catch (err) {
            console.error("Error booking", err);
            alert("Server error. Check backend.");
            confirmBookingBtn.innerText = "Confirm Appointment →";
        }
    });

    // INIT
    loadDoctors();
});


