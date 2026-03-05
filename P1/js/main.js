// ===============================
// MAIN JAVASCRIPT - CuraHealth
// ===============================

const API_BASE_URL = "http://localhost:5000/api";

// =====================================
// TOAST NOTIFICATION SYSTEM
// =====================================
const TOAST_DURATION = 4500; // ms before auto-dismiss
let toastIdCounter = 0;

const TOAST_CONFIGS = {
  success: { icon: '✅', title: 'Success', msg: 'Action completed successfully', action: 'Great' },
  info: { icon: '🔔', title: 'Information', msg: 'Here is some info for you', action: 'Okay' },
  warning: { icon: '⚠️', title: 'Warning', msg: "Please check this before proceeding", action: 'Got it' },
  error: { icon: '❌', title: 'Error', msg: 'An error occurred. Please try again.', action: 'Dismiss' }
};

function showToast(type, customMsg = null, customTitle = null) {
  const container = document.getElementById("toast-container");
  if (!container) {
    // Fallback to alert if container doesn't exist
    alert(customMsg || TOAST_CONFIGS[type]?.msg || "Action performed");
    return;
  }

  const config = TOAST_CONFIGS[type] || TOAST_CONFIGS['info'];
  const id = `toast-${toastIdCounter++}`;

  const title = customTitle || config.title;
  const msg = customMsg || config.msg;

  const toastDiv = document.createElement("div");
  toastDiv.className = `toast ${type}`;
  toastDiv.id = id;

  toastDiv.innerHTML = `
    <div class="toast-icon">${config.icon}</div>
    <div class="toast-body">
      <div class="toast-title">${title}</div>
      <div class="toast-msg">${msg}</div>
      <!-- <button class="toast-action" onclick="removeToast('${id}')">${config.action} →</button> -->
    </div>
    <button class="toast-close" onclick="removeToast('${id}')">×</button>
    <div class="toast-progress" style="animation-duration: ${TOAST_DURATION}ms"></div>
  `;

  container.appendChild(toastDiv);

  const timerId = setTimeout(() => {
    removeToast(id);
  }, TOAST_DURATION);

  toastDiv.dataset.timer = timerId;
}

window.removeToast = function (id) {
  const toast = document.getElementById(id);
  if (!toast) return;

  if (toast.dataset.timer) {
    clearTimeout(parseInt(toast.dataset.timer));
  }

  toast.classList.add("removing");
  toast.addEventListener("animationend", () => {
    toast.remove();
  }, { once: true });
};

function slotLabelToMinutes(slotLabel) {
  const match = (slotLabel || "").trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return null;

  let hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  const meridiem = match[3].toUpperCase();

  if (meridiem === "PM" && hours !== 12) hours += 12;
  if (meridiem === "AM" && hours === 12) hours = 0;

  return (hours * 60) + minutes;
}

function isSameCalendarDate(d1, d2) {
  return d1.getFullYear() === d2.getFullYear()
    && d1.getMonth() === d2.getMonth()
    && d1.getDate() === d2.getDate();
}

function findRecommendedSlotLabel(slotLabels, selectedDateValue) {
  if (!Array.isArray(slotLabels) || slotLabels.length === 0 || !selectedDateValue) {
    return null;
  }

  const now = new Date();
  const selectedDate = new Date(`${selectedDateValue}T00:00:00`);

  // For future dates, pick the first slot.
  if (!isSameCalendarDate(selectedDate, now)) {
    return slotLabels[0] || null;
  }

  // For today, suggest the first slot at least 30 mins ahead.
  const currentMinutes = now.getHours() * 60 + now.getMinutes() + 30;
  return slotLabels.find((slot) => {
    const slotMinutes = slotLabelToMinutes(slot);
    return slotMinutes !== null && slotMinutes >= currentMinutes;
  }) || null;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

document.addEventListener("DOMContentLoaded", () => {

  // Create toast container if it doesn't exist
  if (!document.getElementById("toast-container")) {
    const toastContainer = document.createElement("div");
    toastContainer.id = "toast-container";
    document.body.appendChild(toastContainer);
  }

  // =====================================
  // GLOBAL LOGOUT FUNCTIONALITY
  // =====================================
  const logoutBtn = document.getElementById("logoutBtn");
  if (logoutBtn) {
    logoutBtn.addEventListener("click", () => {
      localStorage.removeItem("user");
      localStorage.removeItem("selectedDoctor");
      window.location.href = "login.html";
    });
  }

  const homeLink = document.getElementById("homeLink");
  if (homeLink) {
    const user = JSON.parse(localStorage.getItem("user"));
    homeLink.href = user?.role === "doctor" ? "doctor_dashboard.html" : "doctors.html";
  }

  const parseOptionalCoordinate = (value) => {
    const normalized = String(value ?? "").trim();
    if (!normalized) return null;
    const n = Number(normalized);
    return Number.isFinite(n) ? n : NaN;
  };

  const buildDoctorLocationPayload = ({ specialty, city, clinicAddress, latitudeValue, longitudeValue }) => {
    const normalizedSpecialty = String(specialty || "").trim();
    const normalizedCity = String(city || "").trim();
    const normalizedAddress = String(clinicAddress || "").trim();
    const latitude = parseOptionalCoordinate(latitudeValue);
    const longitude = parseOptionalCoordinate(longitudeValue);

    if (!normalizedSpecialty || !normalizedCity) {
      return { error: "Specialty and city are required." };
    }

    if (Number.isNaN(latitude) || Number.isNaN(longitude)) {
      return { error: "Latitude and longitude must be valid numbers." };
    }

    const hasLat = latitude !== null;
    const hasLng = longitude !== null;
    if (hasLat !== hasLng) {
      return { error: "Please provide both latitude and longitude." };
    }

    const hasAddress = Boolean(normalizedAddress);
    const hasCoords = hasLat && hasLng;
    if (!hasAddress && !hasCoords) {
      return { error: "Please provide an exact clinic address or choose a map location." };
    }

    if (hasCoords) {
      if (latitude < -90 || latitude > 90) {
        return { error: "Latitude must be between -90 and 90." };
      }
      if (longitude < -180 || longitude > 180) {
        return { error: "Longitude must be between -180 and 180." };
      }
    }

    return {
      payload: {
        specialty: normalizedSpecialty,
        city: normalizedCity,
        clinic_address: normalizedAddress || null,
        latitude: hasCoords ? latitude : null,
        longitude: hasCoords ? longitude : null,
      }
    };
  };

  const initLocationPicker = ({ mapId, latInputId, lngInputId, useCurrentBtnId }) => {
    const mapEl = document.getElementById(mapId);
    const latInput = document.getElementById(latInputId);
    const lngInput = document.getElementById(lngInputId);
    const useCurrentBtn = useCurrentBtnId ? document.getElementById(useCurrentBtnId) : null;

    if (!mapEl || !latInput || !lngInput || typeof L === "undefined") {
      return {
        setCoordinates: () => { },
        invalidate: () => { }
      };
    }

    const map = L.map(mapEl).setView([20.5937, 78.9629], 5);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19
    }).addTo(map);

    let marker = null;

    const setCoordinates = (lat, lng, shouldCenter = true) => {
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

      latInput.value = lat.toFixed(6);
      lngInput.value = lng.toFixed(6);

      if (!marker) {
        marker = L.marker([lat, lng]).addTo(map);
      } else {
        marker.setLatLng([lat, lng]);
      }

      if (shouldCenter) {
        map.setView([lat, lng], Math.max(map.getZoom(), 14));
      }
    };

    const updateFromInputs = () => {
      const lat = parseOptionalCoordinate(latInput.value);
      const lng = parseOptionalCoordinate(lngInput.value);
      if (lat === null || lng === null || Number.isNaN(lat) || Number.isNaN(lng)) return;
      setCoordinates(lat, lng, false);
    };

    map.on("click", (e) => {
      setCoordinates(e.latlng.lat, e.latlng.lng, true);
    });

    latInput.addEventListener("change", updateFromInputs);
    lngInput.addEventListener("change", updateFromInputs);

    if (useCurrentBtn) {
      useCurrentBtn.addEventListener("click", () => {
        if (!navigator.geolocation) {
          showToast('warning', "Geolocation is not supported in this browser.", "Location Unavailable");
          return;
        }

        navigator.geolocation.getCurrentPosition(
          (position) => {
            setCoordinates(position.coords.latitude, position.coords.longitude, true);
            showToast('success', "Location captured from your device.", "Location Updated");
          },
          () => {
            showToast('error', "Unable to fetch current location. Please click on map.", "Location Error");
          },
          { enableHighAccuracy: true, timeout: 10000 }
        );
      });
    }

    updateFromInputs();

    const invalidate = () => map.invalidateSize();
    window.addEventListener("resize", invalidate);
    setTimeout(invalidate, 100);

    return { setCoordinates, invalidate };
  };

  // =====================================
  // INDEX PAGE AUTHENTICATION STATE
  // =====================================
  const authButtons = document.getElementById("authButtons");
  const dashboardButton = document.getElementById("dashboardButton");

  if (authButtons && dashboardButton) {
    const user = JSON.parse(localStorage.getItem("user"));
    if (user) {
      authButtons.style.display = "none";
      dashboardButton.style.display = "flex";

      // Update link based on role
      const dashboardLink = dashboardButton.querySelector("a");
      if (dashboardLink) {
        dashboardLink.href = user.role === "doctor" ? "doctor_dashboard.html" : "doctors.html";
      }
    }
  }

  // =====================================
  // LOGIN FUNCTIONALITY (REAL BACKEND)
  // =====================================
  const loginForm = document.getElementById("loginForm");

  if (loginForm) {
    loginForm.addEventListener("submit", async (e) => {
      e.preventDefault();

      const email = document.getElementById("email").value.trim();
      const password = document.getElementById("password").value.trim();

      if (!email || !password) {
        showToast('warning', "Please enter email and password", "Missing Information");
        return;
      }

      try {
        const response = await fetch(`${API_BASE_URL}/auth/login`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({ email, password })
        });

        const data = await response.json();

        if (response.ok) {
          showToast('success', "Welcome back to CuraHealth!", "Login Successful");

          localStorage.setItem("user", JSON.stringify(data.user));

          // Delay redirect slightly so toast is visible
          setTimeout(() => {
            if (data.user.role === "doctor") {
              window.location.href = "doctor_dashboard.html";
            } else {
              window.location.href = "doctors.html";
            }
          }, 1000);

        } else {
          showToast('error', data.message, "Login Failed");
        }

      } catch (error) {
        console.error("Login error:", error);
        showToast('error', "Server error. Make sure backend is running.", "Connection Failed");
      }
    });
  }

  // =====================================
  // SIGNUP FUNCTIONALITY (REAL BACKEND)
  // =====================================
  const signupForm = document.getElementById("signupForm");
  const signupLocationPicker = initLocationPicker({
    mapId: "signupMapPicker",
    latInputId: "signupLatitude",
    lngInputId: "signupLongitude",
    useCurrentBtnId: "signupUseCurrentLocation"
  });

  if (signupForm) {
    signupForm.addEventListener("submit", async (e) => {
      e.preventDefault();

      const name = document.getElementById("name").value.trim();
      const email = document.getElementById("email").value.trim();
      const password = document.getElementById("password").value.trim();
      const role = document.getElementById("role")
        ? document.getElementById("role").value
        : "user";
      const specialty = document.getElementById("signupSpecialty")?.value || "";
      const city = document.getElementById("signupCity")?.value || "";
      const clinicAddress = document.getElementById("signupClinicAddress")?.value || "";
      const latitudeValue = document.getElementById("signupLatitude")?.value || "";
      const longitudeValue = document.getElementById("signupLongitude")?.value || "";

      if (!name || !email || !password) {
        showToast('warning', "Please fill all required fields", "Missing Information");
        return;
      }

      const payload = { name, email, password, role };

      if (role === "doctor") {
        const locationResult = buildDoctorLocationPayload({
          specialty,
          city,
          clinicAddress,
          latitudeValue,
          longitudeValue
        });

        if (locationResult.error) {
          showToast('warning', locationResult.error, "Location Required");
          return;
        }

        Object.assign(payload, locationResult.payload);
      }

      try {
        const response = await fetch(`${API_BASE_URL}/auth/signup`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify(payload)
        });

        const data = await response.json();

        if (response.ok) {
          showToast('success', "Your account has been created!", "Signup Successful");
          setTimeout(() => {
            window.location.href = "login.html";
          }, 1000);
        } else {
          showToast('error', data.message, "Signup Failed");
        }

      } catch (error) {
        console.error("Signup error:", error);
        showToast('error', "Server error. Make sure backend is running.", "Connection Failed");
      }
    });

    signupForm.addEventListener("click", () => {
      signupLocationPicker.invalidate();
    });
  }

  // =====================================
  // FETCH DOCTORS LIST
  // =====================================
  const doctorListContainer = document.getElementById("doctorListContainer");

  if (doctorListContainer) {
    const fetchDoctors = async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/doctors`);
        const doctors = await response.json();

        doctorListContainer.innerHTML = ""; // Clear existing

        if (doctors.length === 0) {
          doctorListContainer.innerHTML = "<p>No doctors found.</p>";
          return;
        }

        doctors.forEach(doc => {
          const card = document.createElement("div");
          card.className = "doctor-card";
          const locationLabel = [doc.clinic_address, doc.city].filter(Boolean).join(", ") || doc.city || "N/A";

          // Generate initials
          const initials = doc.name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();

          card.innerHTML = `
            <div class="avatar">${initials}</div>
            <h3>Dr. ${doc.name}</h3>
            <p>${doc.specialty}</p>
            <span style="font-size: 0.9rem; color: var(--text-secondary); display: block; margin-bottom: 1.5rem;">📍 ${locationLabel}</span>
            <button class="btn primary book-btn" style="width: 100%;" data-id="${doc.id}" data-name="${doc.name}" data-specialty="${doc.specialty}">Book Appointment</button>
          `;
          doctorListContainer.appendChild(card);
        });

        // Add event listeners to dynamically created buttons
        document.querySelectorAll(".book-btn").forEach(btn => {
          btn.addEventListener("click", (e) => {
            const docId = e.target.getAttribute("data-id");
            const docName = e.target.getAttribute("data-name");
            const docSpecialty = e.target.getAttribute("data-specialty");

            // Store selected doctor in local storage and redirect
            localStorage.setItem("selectedDoctor", JSON.stringify({ id: docId, name: docName, specialty: docSpecialty }));
            window.location.href = "appointment.html";
          });
        });

      } catch (error) {
        console.error("Error fetching doctors:", error);
        doctorListContainer.innerHTML = "<p>Error loading doctors. Make sure backend is running.</p>";
      }
    };

    fetchDoctors();
  }

  // =====================================
  // APPOINTMENT PAGE LOGIC
  // =====================================
  const appointmentForm = document.getElementById("appointmentForm");
  const doctorTagline = document.getElementById("doctorTagline");

  if (appointmentForm && doctorTagline) {
    const selectedDoctor = JSON.parse(localStorage.getItem("selectedDoctor"));
    const user = JSON.parse(localStorage.getItem("user"));
    const recommendationEl = document.getElementById("slotRecommendation");
    const applyRecommendedSlotBtn = document.getElementById("applyRecommendedSlot");
    const dateField = appointmentForm.querySelector('input[type="date"]');
    const slots = Array.from(document.querySelectorAll(".slot"));
    let currentRecommendedSlot = null;

    if (selectedDoctor) {
      doctorTagline.innerText = `${selectedDoctor.name} – ${selectedDoctor.specialty}`;
    } else {
      doctorTagline.innerText = `Please select a doctor first`;
    }

    // Time slot selection + smart recommendation
    if (slots.length > 0) {
      const setActiveSlotByLabel = (slotLabel) => {
        slots.forEach((s) => {
          const isActive = s.innerText.trim() === slotLabel;
          s.classList.toggle("active-slot", isActive);
        });
      };

      const refreshRecommendation = () => {
        const slotLabels = slots.map((s) => s.innerText.trim());
        currentRecommendedSlot = findRecommendedSlotLabel(slotLabels, dateField.value);

        slots.forEach((s) => s.classList.remove("recommended-slot"));
        if (currentRecommendedSlot) {
          const recommendedButton = slots.find((s) => s.innerText.trim() === currentRecommendedSlot);
          if (recommendedButton) {
            recommendedButton.classList.add("recommended-slot");
          }
        }

        if (recommendationEl) {
          if (!dateField.value) {
            recommendationEl.innerText = "Pick a date to see the smartest slot suggestion.";
          } else if (currentRecommendedSlot) {
            recommendationEl.innerText = `Recommended slot: ${currentRecommendedSlot}`;
          } else {
            recommendationEl.innerText = "No future slot is left for today. Try another date.";
          }
        }

        if (applyRecommendedSlotBtn) {
          applyRecommendedSlotBtn.style.display = currentRecommendedSlot ? "inline-flex" : "none";
        }
      };

      slots.forEach(slot => {
        slot.addEventListener("click", function (e) {
          e.preventDefault();
          setActiveSlotByLabel(this.innerText.trim());
        });
      });

      if (dateField) {
        dateField.min = new Date().toISOString().split("T")[0];
        dateField.addEventListener("change", refreshRecommendation);
      }

      if (applyRecommendedSlotBtn) {
        applyRecommendedSlotBtn.addEventListener("click", () => {
          if (!currentRecommendedSlot) return;
          setActiveSlotByLabel(currentRecommendedSlot);
        });
      }

      refreshRecommendation();
    }

    appointmentForm.addEventListener("submit", async (e) => {
      e.preventDefault();

      if (!selectedDoctor || !user) {
        showToast('error', "Missing doctor or user information. Please try again.", "Booking Error");
        return;
      }

      const date = dateField.value;
      const selectedSlot = document.querySelector(".active-slot");

      if (!date) {
        showToast('warning', "Please select a date for your appointment", "Date Required");
        return;
      }

      if (!selectedSlot) {
        showToast('warning', "Please select a time slot from the available options", "Time Required");
        return;
      }

      const time = selectedSlot.innerText;

      try {
        const response = await fetch(`${API_BASE_URL}/appointments`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            user_id: user.id,
            doctor_id: selectedDoctor.id,
            date: date,
            time: time
          })
        });

        const data = await response.json();

        if (response.ok) {
          showToast('success', `Appointment with Dr. ${selectedDoctor.name} confirmed for ${date} at ${time}`, "Appointment Booked!");
          setTimeout(() => {
            window.location.href = "reports.html";
          }, 1500);
        } else {
          showToast('error', data.message || "Failed to book appointment", "Booking Failed");
        }
      } catch (err) {
        console.error("Error booking appointment", err);
        showToast('error', "Server error. Check backend.", "Connection Error");
      }
    });
  }

  // =====================================
  // DOCTOR DASHBOARD (REAL API)
  // =====================================
  const doctorDashboardContainer = document.getElementById("doctorDashboardContainer");
  const doctorProfileForm = document.getElementById("doctorProfileForm");
  const doctorReportsContainer = document.getElementById("doctorReportsContainer");

  if (doctorDashboardContainer) {
    const user = JSON.parse(localStorage.getItem("user"));
    if (user && user.role === "doctor") {
      const doctorProfileLocationPicker = initLocationPicker({
        mapId: "doctorProfileMapPicker",
        latInputId: "docLatitude",
        lngInputId: "docLongitude",
        useCurrentBtnId: "docUseCurrentLocation"
      });

      const loadDoctorProfile = async () => {
        try {
          const res = await fetch(`${API_BASE_URL}/doctors`);
          const doctors = await res.json();
          if (!res.ok || !Array.isArray(doctors)) return;

          const profile = doctors.find((d) => Number(d.user_id) === Number(user.id));
          if (!profile) return;

          const specialtyInput = document.getElementById("docSpecialty");
          const cityInput = document.getElementById("docCity");
          const clinicAddressInput = document.getElementById("docClinicAddress");
          const latInput = document.getElementById("docLatitude");
          const lngInput = document.getElementById("docLongitude");

          if (specialtyInput) specialtyInput.value = profile.specialty || "";
          if (cityInput) cityInput.value = profile.city || "";
          if (clinicAddressInput) clinicAddressInput.value = profile.clinic_address || "";
          if (latInput) latInput.value = profile.latitude ?? "";
          if (lngInput) lngInput.value = profile.longitude ?? "";

          const lat = Number(profile.latitude);
          const lng = Number(profile.longitude);
          if (Number.isFinite(lat) && Number.isFinite(lng)) {
            doctorProfileLocationPicker.setCoordinates(lat, lng, true);
          } else {
            doctorProfileLocationPicker.invalidate();
          }
        } catch (error) {
          console.error("Unable to load doctor profile:", error);
        }
      };

      loadDoctorProfile();

      // 1. Handle Profile Update
      if (doctorProfileForm) {
        doctorProfileForm.addEventListener("submit", async (e) => {
          e.preventDefault();
          const specialty = document.getElementById("docSpecialty").value.trim();
          const city = document.getElementById("docCity").value.trim();
          const clinicAddress = document.getElementById("docClinicAddress")?.value || "";
          const latitudeValue = document.getElementById("docLatitude")?.value || "";
          const longitudeValue = document.getElementById("docLongitude")?.value || "";

          const locationResult = buildDoctorLocationPayload({
            specialty,
            city,
            clinicAddress,
            latitudeValue,
            longitudeValue
          });

          if (locationResult.error) {
            showToast('warning', locationResult.error, 'Location Required');
            return;
          }

          try {
            const res = await fetch(`${API_BASE_URL}/doctors/${user.id}`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(locationResult.payload)
            });
            if (res.ok) {
              showToast('success', 'Your professional details have been updated.', 'Profile Updated');
            } else {
              showToast('error', 'Failed to update profile details.', 'Update Failed');
            }
          } catch (err) {
            console.error("Profile update error:", err);
            showToast('error', 'Server error while updating profile.', 'System Error');
          }
        });
      }

      // 2. Fetch Appointments
      const fetchDoctorAppointments = async () => {
        try {
          doctorDashboardContainer.innerHTML = "<p>Loading your appointments...</p>";
          const response = await fetch(`${API_BASE_URL}/doctor-appointments/${user.id}`);
          const appts = await response.json();

          if (!response.ok) {
            doctorDashboardContainer.innerHTML = "<p>Error loading appointments.</p>";
            return;
          }

          if (appts.length === 0) {
            doctorDashboardContainer.innerHTML = "<p style='color: var(--text-light); text-align: center; width: 100%;'>You have no upcoming appointments.</p>";
            return;
          }

          let html = "";
          appts.forEach(a => {
            const date = new Date(a.date).toLocaleDateString();
            const currentStatus = a.status || "Pending";
            let statusColor = "#f39c12"; // orange for Pending
            if (currentStatus === "Accepted") statusColor = "#2ecc71"; // green
            else if (currentStatus === "Declined") statusColor = "#e74c3c"; // red
            else if (currentStatus === "Completed") statusColor = "#95a5a6"; // gray

            html += `<div class="report-card">
              <div style="display: flex; justify-content: space-between; align-items: start; margin-bottom: 1rem;">
                <p style="margin: 0; font-family: 'DM Sans', sans-serif; font-weight: 500; font-size: 1.1rem; color: var(--text-primary);">
                  📅 ${date} at ${a.time}
                </p>
                <span class="badge" style="background: ${statusColor};">${currentStatus}</span>
              </div>
              <p style="margin-bottom: 0.5rem; color: var(--text-secondary);">Patient: <span style="font-weight: 500; color: var(--text-primary);">${a.patient_name}</span></p>
              <p style="font-size: 0.9rem; color: var(--text-secondary);">Contact: ${a.patient_email}</p>
              
              <div style="margin-top: 1.5rem; display: flex; gap: 10px;">
                <button class="btn primary" style="padding: 6px 16px; font-size: 0.9rem;" onclick="updateAppointmentStatus(${a.id}, 'Accepted')">Accept</button>
                <button class="btn outline" style="padding: 6px 16px; font-size: 0.9rem; border-color: #e74c3c; color: #e74c3c; background: transparent;" onclick="updateAppointmentStatus(${a.id}, 'Declined')" onmouseover="this.style.background='#fff0f0'" onmouseout="this.style.background='transparent'">Decline</button>
                <button class="btn outline" style="padding: 6px 16px; font-size: 0.9rem; border-color: #95a5a6; color: #95a5a6; background: transparent;" onclick="updateAppointmentStatus(${a.id}, 'Completed')" onmouseover="this.style.background='#f8f9fa'" onmouseout="this.style.background='transparent'">Complete</button>
              </div>
            </div>`;
          });
          doctorDashboardContainer.innerHTML = html;
        } catch (error) {
          console.error("Error drawing dashboard", error);
          doctorDashboardContainer.innerHTML = "<p>Error loading appointments.</p>";
        }
      };

      // Define global status update function
      window.updateAppointmentStatus = async (id, status) => {
        try {
          const res = await fetch(`${API_BASE_URL}/appointments/${id}/status`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status })
          });
          if (res.ok) {
            showToast('info', `Appointment status changed to ${status}`, "Status Updated");
            fetchDoctorAppointments(); // re-render list
          } else {
            showToast('error', "Failed to update status", "Action Failed");
          }
        } catch (e) {
          console.error(e);
          showToast('error', "Server error", "System Error");
        }
      };

      // 3. Fetch Reports for Review
      const fetchDoctorReports = async () => {
        if (!doctorReportsContainer) return;
        try {
          doctorReportsContainer.innerHTML = "<p>Loading reports...</p>";
          const res = await fetch(`${API_BASE_URL}/doctor-reports/${user.id}`);
          const reports = await res.json();

          if (!res.ok || reports.length === 0) {
            doctorReportsContainer.innerHTML = "<p style='color: var(--text-light); text-align: center; width: 100%;'>No patient reports to review.</p>";
            return;
          }

          let html = "";
          reports.forEach(r => {
            const date = new Date(r.upload_date).toLocaleDateString();
            html += `<div class="report-card">
                    <p style="font-family: 'DM Sans', sans-serif; font-weight: 500; font-size: 1.1rem; color: var(--text-primary); margin-bottom: 0.5rem;">📄 ${r.file_name}</p>
                    <p style="font-size: 0.9rem; color: var(--text-secondary); margin-bottom: 1rem;">Uploaded: ${date}</p>
                    <p style="color: var(--text-secondary);">Patient: <span style="font-weight: 500; color: var(--text-primary);">${r.patient_name}</span></p>
                    
                    ${r.status === 'Reviewed' ? `
                       <div style="margin-top: 1.5rem; padding: 1rem; background: var(--bg-surface); border-left: 3px solid var(--primary); border-radius: 8px;">
                         <p style="margin: 0 0 0.5rem 0; color: var(--primary-dark); font-size: 0.9rem; font-weight: 500;">Your Response:</p>
                         <p style="margin: 0; color: var(--text-primary);">${r.doctor_response}</p>
                       </div>
                    ` : `
                       <div style="margin-top: 1.5rem;">
                           <textarea id="resp_${r.id}" rows="3" style="width: 100%; padding: 12px; border-radius: 12px; border: 1.5px solid #e2e8f0; background: var(--white); font-family: 'DM Sans', sans-serif;" placeholder="Write your response, prescription, or feedback here..."></textarea>
                           <button class="btn primary" style="margin-top: 10px; font-size: 0.9rem;" onclick="submitReportResponse(${r.id})">Submit Response</button>
                       </div>
                    `}
                  </div>`;
          });
          doctorReportsContainer.innerHTML = html;
        } catch (e) {
          console.error(e);
          doctorReportsContainer.innerHTML = "<p>Error loading reports.</p>";
        }
      };

      // Define global report response function
      window.submitReportResponse = async (id) => {
        const respInput = document.getElementById(`resp_${id}`);
        if (!respInput) return;
        const respText = respInput.value.trim();

        if (!respText) {
          showToast('warning', "Please enter a response before submitting.", "Empty Response");
          return;
        }

        try {
          const res = await fetch(`${API_BASE_URL}/reports/${id}/response`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ doctor_response: respText })
          });
          if (res.ok) {
            showToast('success', "Your response has been sent to the patient.", "Response Submitted");
            fetchDoctorReports(); // re-render
          } else {
            showToast('error', "Failed to submit response", "Submission Failed");
          }
        } catch (e) {
          console.error(e);
          showToast('error', "Server error", "System Error");
        }
      }

      // Initial Load
      fetchDoctorAppointments();
      fetchDoctorReports();
    }
  }

  // =====================================
  // REPORT UPLOAD (REAL API)
  // =====================================
  const uploadBtn = document.getElementById("uploadBtn");
  const reportListContainer = document.querySelector(".report-list");

  if (uploadBtn && reportListContainer) {
    const user = JSON.parse(localStorage.getItem("user"));

    // Fetch user's reports and appointments
    const fetchUserHistory = async () => {
      if (!user) return;

      try {
        reportListContainer.innerHTML = "<h3 style='margin-bottom: 10px;'>Your Appointments</h3><div id='appointmentsList' class='doctor-list'>Loading...</div><h3 style='margin-top:40px; margin-bottom: 10px;'>Your Reports</h3><div id='myReportsList' class='doctor-list'>Loading...</div>";

        // 1. Fetch appointments
        const apptRes = await fetch(`${API_BASE_URL}/appointments/${user.id}`);
        const appts = await apptRes.json();

        let apptHtml = "";
        if (appts.length === 0) apptHtml = "<p>No appointments found.</p>";
        else {
          appts.forEach(a => {
            const formattedDate = new Date(a.date).toLocaleDateString();
            const currentStatus = a.status || "Pending";
            let statusColor = "#f39c12"; // orange for Pending
            if (currentStatus === "Accepted") statusColor = "#2ecc71"; // green
            else if (currentStatus === "Declined") statusColor = "#e74c3c"; // red
            else if (currentStatus === "Completed") statusColor = "#95a5a6"; // gray

            apptHtml += `<div class="report-card">
              <div style="display: flex; justify-content: space-between; align-items: start; margin-bottom: 0.5rem;">
                <p style="margin: 0; font-family: 'DM Sans', sans-serif; font-weight: 500; font-size: 1.1rem; color: var(--text-primary);">
                  📅 ${formattedDate} at ${a.time}
                </p>
                <span class="badge" style="background: ${statusColor};">${currentStatus}</span>
              </div>
              <p style="color: var(--text-secondary); margin-top: 0.5rem;">With: <span style="font-weight: 500; color: var(--text-primary);">Dr. ${a.doctor_name}</span></p>
              <p style="font-size: 0.9rem; color: var(--primary);">${a.specialty}</p>
            </div>`;
          });
        }
        document.getElementById("appointmentsList").innerHTML = apptHtml;

        // 2. Fetch reports
        const repRes = await fetch(`${API_BASE_URL}/reports/${user.id}`);
        const reports = await repRes.json();

        let repHtml = "";
        if (reports.length === 0) repHtml = "<p>No reports uploaded yet.</p>";
        else {
          reports.forEach(r => {
            const date = new Date(r.upload_date).toLocaleDateString();
            repHtml += `<div class="report-card">
              <div style="display: flex; justify-content: space-between; align-items: start; margin-bottom: 1rem;">
                <p style="margin: 0; font-family: 'DM Sans', sans-serif; font-weight: 500; font-size: 1.05rem; color: var(--text-primary);">📄 ${r.file_name}</p>
                <p style="margin: 0; font-size: 0.85rem; color: var(--text-secondary);">Uploaded: ${date}</p>
              </div>
              ${r.status === 'Reviewed' ? `
                 <div style="margin-top: 1.5rem; padding: 1rem; background: var(--bg-surface); border-left: 3px solid var(--primary); border-radius: 8px;">
                   <p style="margin: 0 0 0.5rem 0; color: var(--primary-dark); font-size: 0.9rem; font-weight: 500;">Doctor Response:</p>
                   <p style="margin: 0; color: var(--text-primary);">${r.doctor_response}</p>
                 </div>
              ` : `
                 <div style="margin-top: 1.5rem; padding: 0.8rem; background: #fff8e1; border-radius: 8px; border-left: 3px solid #f39c12;">
                   <p style="margin: 0; color: #d68910; font-size: 0.9rem; font-weight: 500;"><em>Pending Doctor Review...</em></p>
                 </div>
              `}
            </div>`;
          });
        }
        document.getElementById("myReportsList").innerHTML = repHtml;


      } catch (err) {
        console.error("Error fetching history", err);
        reportListContainer.innerHTML = "<p>Error loading data.</p>";
      }
    };

    fetchUserHistory();

    // Simulated file upload
    uploadBtn.addEventListener("click", async () => {
      if (!user) {
        showToast('warning', "Please login to upload reports.", "Authentication Required");
        return;
      }

      const fileName = prompt("Enter a name for the report (e.g., Blood_Test.pdf):", `Report_${Math.floor(Math.random() * 1000)}.pdf`);

      if (!fileName) return; // User cancelled

      try {
        const response = await fetch(`${API_BASE_URL}/reports`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ user_id: user.id, file_name: fileName })
        });

        if (response.ok) {
          showToast('success', `${fileName} has been uploaded to your records.`, "Upload Successful");
          fetchUserHistory(); // Refresh list
        } else {
          const data = await response.json();
          showToast('error', data.message || "Failed to upload report", "Upload Failed");
        }
      } catch (err) {
        console.error("Upload error", err);
        showToast('error', "Error uploading report. Please try again.", "Upload Error");
      }
    });
  }

  // =====================================
  // PATIENT HEALTH PASSPORT
  // =====================================
  const healthPassportContainer = document.getElementById("healthPassportContainer");

  if (healthPassportContainer) {
    const user = JSON.parse(localStorage.getItem("user"));

    const renderHealthPassport = async () => {
      if (!user) {
        healthPassportContainer.innerHTML = "<p>Please login first.</p>";
        return;
      }

      try {
        const [apptRes, reportRes] = await Promise.all([
          fetch(`${API_BASE_URL}/appointments/${user.id}`),
          fetch(`${API_BASE_URL}/reports/${user.id}`)
        ]);

        const appts = await apptRes.json();
        const reports = await reportRes.json();

        if (!apptRes.ok || !reportRes.ok) {
          healthPassportContainer.innerHTML = "<p>Unable to load your health passport right now.</p>";
          return;
        }

        const appointments = Array.isArray(appts) ? appts : [];
        const uploadedReports = Array.isArray(reports) ? reports : [];

        const completedCount = appointments.filter((a) => (a.status || "").toLowerCase() === "completed").length;
        const pendingCount = appointments.filter((a) => (a.status || "pending").toLowerCase() === "pending").length;
        const reviewedCount = uploadedReports.filter((r) => (r.status || "").toLowerCase() === "reviewed").length;

        const specialtyCounts = {};
        appointments.forEach((a) => {
          const specialty = (a.specialty || "").trim();
          if (!specialty) return;
          specialtyCounts[specialty] = (specialtyCounts[specialty] || 0) + 1;
        });

        let topSpecialty = "N/A";
        let topSpecialtyCount = 0;
        Object.entries(specialtyCounts).forEach(([specialty, count]) => {
          if (count > topSpecialtyCount) {
            topSpecialty = specialty;
            topSpecialtyCount = count;
          }
        });

        const timelineItems = [
          ...appointments.map((a) => ({
            sortDate: new Date(a.date),
            title: `Appointment with Dr. ${escapeHtml(a.doctor_name || "Unknown")}`,
            subtitle: `${escapeHtml(a.specialty || "Specialty N/A")} • ${(a.status || "Pending")}`,
            dateLabel: new Date(a.date).toLocaleDateString()
          })),
          ...uploadedReports.map((r) => ({
            sortDate: new Date(r.upload_date),
            title: `Report uploaded: ${escapeHtml(r.file_name || "Unnamed Report")}`,
            subtitle: `Status: ${escapeHtml(r.status || "Pending Review")}`,
            dateLabel: new Date(r.upload_date).toLocaleDateString()
          }))
        ]
          .filter((item) => !Number.isNaN(item.sortDate.getTime()))
          .sort((a, b) => b.sortDate - a.sortDate)
          .slice(0, 8);

        const identitySeed = `${user.id || 0}${(user.name || "").replace(/\s+/g, "").toUpperCase()}`;
        const suffix = (identitySeed.slice(-2) || "CH").padEnd(2, "X");
        const passportId = `CH-${String(user.id || 0).padStart(4, "0")}-${suffix}`;

        const vaccinationItems = uploadedReports.slice(0, 3);
        const vaccinationsHtml = vaccinationItems.length
          ? vaccinationItems.map((r) => `
              <div class="hp-vax-item">
                <div class="hp-title-row" style="margin-bottom: 4px;">
                  <strong>${escapeHtml(r.file_name || "Medical Report")}</strong>
                  <span class="hp-badge">${(r.status || "").toLowerCase() === "reviewed" ? "Verified" : "Pending"}</span>
                </div>
                <p>${escapeHtml(r.status || "Awaiting review")}</p>
                <p>${new Date(r.upload_date).toLocaleDateString()}</p>
              </div>
            `).join("")
          : `<div class="hp-vax-item"><strong>No vaccinations uploaded yet</strong><p>Add reports to build verified records.</p></div>`;

        const conditionItems = Object.entries(specialtyCounts)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 2);
        const conditionsHtml = conditionItems.length
          ? conditionItems.map(([name, count]) => `
              <div class="hp-list-item">
                <strong>${escapeHtml(name)}</strong>
                <p>${count} visit${count > 1 ? "s" : ""}</p>
              </div>
            `).join("")
          : `<div class="hp-list-item"><strong>No conditions tracked</strong><p>Data will appear after appointments.</p></div>`;

        const allergyItems = uploadedReports
          .filter((r) => (r.file_name || "").toLowerCase().includes("allergy"))
          .slice(0, 2);
        const allergiesHtml = allergyItems.length
          ? allergyItems.map((r) => `
              <div class="hp-list-item">
                <strong>${escapeHtml(r.file_name)}</strong>
                <p>${escapeHtml(r.status || "Recorded")}</p>
              </div>
            `).join("")
          : `<div class="hp-list-item"><strong>No known allergies</strong><p>No allergy-related reports found.</p></div>`;

        const primaryContactName = escapeHtml((user.name || "Primary Contact").split(" ")[0]);
        const contactsHtml = `
          <div class="hp-contact">
            <strong>${primaryContactName} Contact</strong>
            <p>Primary</p>
            <p>${escapeHtml(user.email || "Not provided")}</p>
          </div>
          <div class="hp-contact">
            <strong>CuraHealth Support</strong>
            <p>24x7 Assistance</p>
            <p>+1 (555) 123-4567</p>
          </div>
        `;

        const timelineHtml = timelineItems.length
          ? timelineItems.slice(0, 4).map((item) => `
              <div class="hp-vax-item">
                <strong>${item.title}</strong>
                <p>${item.subtitle}</p>
                <p>${item.dateLabel}</p>
              </div>
            `).join("")
          : `<div class="hp-vax-item"><strong>No activity yet</strong><p>Book an appointment to start your timeline.</p></div>`;

        healthPassportContainer.innerHTML = `
          <section class="hp-shell">
            <div class="hp-top">
              <div>
                <span class="hp-pill">Travel Ready</span>
                <h2 class="hp-title">Health Passport</h2>
                <p class="hp-sub">Your universal medical identity for travel and emergencies.</p>
              </div>
              <button class="hp-download" id="passportDownloadBtn">Download PDF</button>
            </div>

            <div class="hp-grid">
              <article class="hp-card hp-identity">
                <div class="hp-qr-wrap">
                  <div class="hp-qr" aria-label="Health passport verification code"></div>
                </div>
                <h3 class="hp-name">${escapeHtml(user.name || "Patient")}</h3>
                <p class="hp-id">ID: ${passportId}</p>

                <div class="hp-mini-grid">
                  <div>
                    <p>Appointments</p>
                    <strong>${appointments.length}</strong>
                  </div>
                  <div>
                    <p>Reports</p>
                    <strong>${uploadedReports.length}</strong>
                  </div>
                  <div>
                    <p>Completed</p>
                    <strong>${completedCount}</strong>
                  </div>
                  <div>
                    <p>Top Specialty</p>
                    <strong>${escapeHtml(topSpecialty)}</strong>
                  </div>
                </div>

                <p class="hp-note">Scan QR code for verification by authorized medical personnel.</p>
              </article>

              <div class="hp-right">
                <article class="hp-card">
                  <div class="hp-title-row">
                    <h3>Vaccinations</h3>
                  </div>
                  ${vaccinationsHtml}
                </article>

                <div class="hp-two-col">
                  <article class="hp-card">
                    <div class="hp-title-row">
                      <h3>Allergies</h3>
                    </div>
                    ${allergiesHtml}
                  </article>
                  <article class="hp-card">
                    <div class="hp-title-row">
                      <h3>Conditions</h3>
                    </div>
                    ${conditionsHtml}
                  </article>
                </div>

                <article class="hp-card">
                  <div class="hp-title-row">
                    <h3>Emergency Contacts</h3>
                    <span class="hp-badge">Updated</span>
                  </div>
                  <div class="hp-contact-grid">${contactsHtml}</div>
                </article>

                <article class="hp-card">
                  <div class="hp-title-row">
                    <h3>Recent Activity</h3>
                    <span class="hp-badge">${pendingCount} pending</span>
                  </div>
                  ${timelineHtml}
                </article>
              </div>
            </div>
          </section>
        `;

        const downloadBtn = document.getElementById("passportDownloadBtn");
        if (downloadBtn) {
          downloadBtn.addEventListener("click", () => window.print());
        }
      } catch (error) {
        console.error("Health passport error:", error);
        healthPassportContainer.innerHTML = "<p>Unable to load your health passport right now.</p>";
      }
    };

    renderHealthPassport();
  }

  // =====================================
  // SETTINGS FORM
  // =====================================
  const settingsForm = document.getElementById("settingsForm");

  if (settingsForm) {
    const user = JSON.parse(localStorage.getItem("user"));

    // Pre-fill
    if (user) {
      const nameInput = document.getElementById("settingsName");
      const emailInput = document.getElementById("settingsEmail");
      if (nameInput) nameInput.value = user.name || "";
      if (emailInput) emailInput.value = user.email || "";
    }

    settingsForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!user) return;

      const name = document.getElementById("settingsName").value.trim();
      const email = document.getElementById("settingsEmail").value.trim();
      const password = document.getElementById("settingsPassword").value;

      const payload = { name, email };
      if (password) payload.password = password;

      try {
        const res = await fetch(`${API_BASE_URL}/users/${user.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        if (res.ok) {
          showToast('success', "Your account details have been securely updated.", "Profile Updated");
          user.name = name;
          user.email = email;
          localStorage.setItem("user", JSON.stringify(user));
          // if password changed, force login? Let's just alert.
        } else {
          showToast('error', "Failed to update profile details.", "Update Failed");
        }
      } catch (err) {
        console.error(err);
        showToast('error', "Server error. Please try again later.", "System Error");
      }
    });
  }

});

// Protect pages
const protectedPages = ["doctors.html", "appointment.html", "reports.html", "health_passport.html", "doctor_dashboard.html", "settings.html"];
const currentPage = window.location.pathname.split("/").pop();

if (protectedPages.includes(currentPage)) {
  const userStr = localStorage.getItem("user");

  if (!userStr) {
    // Cannot use toast here reliably before redirect, so alert is okay, but redirecting with a notice is better.
    // For simplicity, we just redirect. 
    window.location.href = "login.html";
  } else {
    const user = JSON.parse(userStr);

    // Prevent doctors from accessing the patient "Find Doctors" page
    if (user.role === "doctor" && (currentPage === "doctors.html" || currentPage === "appointment.html" || currentPage === "health_passport.html")) {
      window.location.href = "doctor_dashboard.html";
    }

    // Prevent patients from accessing the doctor dashboard
    if (user.role !== "doctor" && currentPage === "doctor_dashboard.html") {
      window.location.href = "doctors.html";
    }
  }
}
