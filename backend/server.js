const express = require("express");
const cors = require("cors");
const bcrypt = require("bcrypt");
const helmet = require("helmet");
const morgan = require("morgan");
const db = require("./config/db");

const app = express();

app.use(cors());
app.use(express.json());
app.use(helmet());
app.use(morgan("dev"));

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALLOWED_ROLES = new Set(["user", "doctor"]);
const ALLOWED_APPOINTMENT_STATUSES = new Set(["Pending", "Accepted", "Declined", "Completed"]);
const INDIA_BOUNDS = {
  minLat: -90,
  maxLat: 90,
  minLng: -180,
  maxLng: 180,
};

function isPositiveInt(value) {
  const n = Number(value);
  return Number.isInteger(n) && n > 0;
}

function isValidDateInput(value) {
  if (!value || typeof value !== "string") return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const dt = new Date(`${value}T00:00:00`);
  return !Number.isNaN(dt.getTime());
}

function parseOptionalCoordinate(value) {
  if (value === undefined || value === null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : NaN;
}

function normalizeDoctorProfileInput(payload = {}) {
  const normalizedSpecialty = String(payload.specialty || "").trim();
  const normalizedCity = String(payload.city || "").trim();
  const normalizedClinicAddress = String(payload.clinic_address || "").trim();
  const normalizedLatitude = parseOptionalCoordinate(payload.latitude);
  const normalizedLongitude = parseOptionalCoordinate(payload.longitude);

  return {
    specialty: normalizedSpecialty,
    city: normalizedCity,
    clinicAddress: normalizedClinicAddress || null,
    latitude: normalizedLatitude,
    longitude: normalizedLongitude,
  };
}

function validateDoctorProfileInput(profile) {
  if (!profile.specialty || !profile.city) {
    return "Specialty and city are required";
  }

  if (Number.isNaN(profile.latitude) || Number.isNaN(profile.longitude)) {
    return "Latitude and longitude must be valid numbers";
  }

  const hasLatitude = profile.latitude !== null;
  const hasLongitude = profile.longitude !== null;
  if (hasLatitude !== hasLongitude) {
    return "Provide both latitude and longitude together";
  }

  const hasAddress = Boolean(profile.clinicAddress);
  const hasCoords = hasLatitude && hasLongitude;
  if (!hasAddress && !hasCoords) {
    return "Please provide an exact clinic address or map coordinates";
  }

  if (hasCoords) {
    if (profile.latitude < INDIA_BOUNDS.minLat || profile.latitude > INDIA_BOUNDS.maxLat) {
      return "Latitude must be between -90 and 90";
    }
    if (profile.longitude < INDIA_BOUNDS.minLng || profile.longitude > INDIA_BOUNDS.maxLng) {
      return "Longitude must be between -180 and 180";
    }
  }

  return null;
}

function ensureDoctorsLocationColumns() {
  const statements = [
    "ALTER TABLE doctors ADD COLUMN clinic_address VARCHAR(255) NULL",
    "ALTER TABLE doctors ADD COLUMN latitude DECIMAL(10,7) NULL",
    "ALTER TABLE doctors ADD COLUMN longitude DECIMAL(10,7) NULL",
  ];

  statements.forEach((sql) => {
    db.query(sql, (err) => {
      if (!err) return;
      if (err.code === "ER_DUP_FIELDNAME") return;
      console.error("Failed schema update for doctors location columns:", err.message);
    });
  });
}

ensureDoctorsLocationColumns();

app.get("/", (req, res) => {
  res.send("CuraHealth Backend Running");
});

app.post("/api/auth/signup", async (req, res) => {
  const { name, email, password, role } = req.body;

  const normalizedName = String(name || "").trim();
  const normalizedEmail = String(email || "").trim().toLowerCase();
  const normalizedPassword = String(password || "");
  const normalizedRole = String(role || "").trim().toLowerCase();

  if (!normalizedName || !normalizedEmail || !normalizedPassword || !normalizedRole) {
    return res.status(400).json({ message: "All fields are required" });
  }
  if (!EMAIL_REGEX.test(normalizedEmail)) {
    return res.status(400).json({ message: "Please enter a valid email address" });
  }
  if (normalizedPassword.length < 6) {
    return res.status(400).json({ message: "Password must be at least 6 characters long" });
  }
  if (!ALLOWED_ROLES.has(normalizedRole)) {
    return res.status(400).json({ message: "Invalid role selected" });
  }

  try {
    db.query("SELECT id FROM users WHERE email = ?", [normalizedEmail], async (err, users) => {
      if (err) {
        console.error(err);
        return res.status(500).json({ message: "Server error" });
      }

      if (users.length > 0) {
        return res.status(409).json({ message: "User already exists" });
      }

      const hashedPassword = await bcrypt.hash(normalizedPassword, 10);
      const insertUserSql = "INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)";

      db.query(insertUserSql, [normalizedName, normalizedEmail, hashedPassword, normalizedRole], (insertErr, userResult) => {
        if (insertErr) {
          console.error(insertErr);
          if (insertErr.code === "ER_DUP_ENTRY") {
            return res.status(409).json({ message: "User already exists" });
          }
          return res.status(500).json({ message: "Signup failed" });
        }

        if (normalizedRole !== "doctor") {
          return res.status(201).json({ message: "Signup successful" });
        }

        const doctorProfile = normalizeDoctorProfileInput(req.body);
        const profileValidationError = validateDoctorProfileInput(doctorProfile);
        if (profileValidationError) {
          db.query("DELETE FROM users WHERE id = ?", [userResult.insertId], () => {
            return res.status(400).json({ message: profileValidationError });
          });
          return;
        }

        const userId = userResult.insertId;

        db.query(
          "INSERT INTO doctors (name, specialty, city, clinic_address, latitude, longitude, user_id) VALUES (?, ?, ?, ?, ?, ?, ?)",
          [
            normalizedName,
            doctorProfile.specialty,
            doctorProfile.city,
            doctorProfile.clinicAddress,
            doctorProfile.latitude,
            doctorProfile.longitude,
            userId,
          ],
          (docErr) => {
            if (docErr) {
              console.error("Error inserting into doctors table:", docErr);
              db.query("DELETE FROM users WHERE id = ?", [userId], () => {
                return res.status(500).json({ message: "Signup failed for doctor profile" });
              });
              return;
            }
            return res.status(201).json({ message: "Signup successful" });
          }
        );
      });
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
});

app.post("/api/auth/login", (req, res) => {
  const { email, password } = req.body;

  const normalizedEmail = String(email || "").trim().toLowerCase();
  const normalizedPassword = String(password || "");

  if (!normalizedEmail || !normalizedPassword) {
    return res.status(400).json({ message: "Email and password required" });
  }
  if (!EMAIL_REGEX.test(normalizedEmail)) {
    return res.status(400).json({ message: "Please enter a valid email address" });
  }

  db.query("SELECT * FROM users WHERE email = ?", [normalizedEmail], async (err, result) => {
    if (err) {
      console.error(err);
      return res.status(500).json({ message: "Server error" });
    }

    if (result.length === 0) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    const user = result[0];
    const isMatch = await bcrypt.compare(normalizedPassword, user.password);

    if (!isMatch) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    res.status(200).json({
      message: "Login successful",
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  });
});

app.put("/api/users/:id", async (req, res) => {
  const { id } = req.params;
  const { name, email, password } = req.body;

  const normalizedName = String(name || "").trim();
  const normalizedEmail = String(email || "").trim().toLowerCase();
  const normalizedPassword = String(password || "");

  if (!isPositiveInt(id)) {
    return res.status(400).json({ message: "Invalid user id" });
  }
  if (!normalizedName || !normalizedEmail) {
    return res.status(400).json({ message: "Name and email are required" });
  }
  if (!EMAIL_REGEX.test(normalizedEmail)) {
    return res.status(400).json({ message: "Please enter a valid email address" });
  }
  if (normalizedPassword && normalizedPassword.length < 6) {
    return res.status(400).json({ message: "Password must be at least 6 characters long" });
  }

  try {
    let sql = "UPDATE users SET name = ?, email = ? WHERE id = ?";
    let params = [normalizedName, normalizedEmail, id];

    if (normalizedPassword) {
      const hashedPassword = await bcrypt.hash(normalizedPassword, 10);
      sql = "UPDATE users SET name = ?, email = ?, password = ? WHERE id = ?";
      params = [normalizedName, normalizedEmail, hashedPassword, id];
    }

    db.query(sql, params, (err, result) => {
      if (err) {
        console.error(err);
        if (err.code === "ER_DUP_ENTRY") {
          return res.status(409).json({ message: "Email already in use" });
        }
        return res.status(500).json({ message: "Server error" });
      }

      if (result.affectedRows === 0) {
        return res.status(404).json({ message: "User not found" });
      }

      res.status(200).json({ message: "Profile updated successfully" });
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

app.get("/api/doctors", (req, res) => {
  db.query("SELECT * FROM doctors", (err, results) => {
    if (err) {
      console.error(err);
      return res.status(500).json({ message: "Server error" });
    }
    res.status(200).json(results);
  });
});

app.put("/api/doctors/:userId", (req, res) => {
  const { userId } = req.params;
  const doctorProfile = normalizeDoctorProfileInput(req.body);

  if (!isPositiveInt(userId)) {
    return res.status(400).json({ message: "Invalid user id" });
  }
  const validationError = validateDoctorProfileInput(doctorProfile);
  if (validationError) {
    return res.status(400).json({ message: validationError });
  }

  const sql = "UPDATE doctors SET specialty = ?, city = ?, clinic_address = ?, latitude = ?, longitude = ? WHERE user_id = ?";
  db.query(
    sql,
    [
      doctorProfile.specialty,
      doctorProfile.city,
      doctorProfile.clinicAddress,
      doctorProfile.latitude,
      doctorProfile.longitude,
      userId,
    ],
    (err, result) => {
    if (err) {
      console.error(err);
      return res.status(500).json({ message: "Server error" });
    }
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Doctor profile not found" });
    }
    res.status(200).json({ message: "Doctor profile updated" });
    }
  );
});

app.get("/api/doctor-appointments/:userId", (req, res) => {
  const { userId } = req.params;

  if (!isPositiveInt(userId)) {
    return res.status(400).json({ message: "Invalid user id" });
  }

  const sql = `
    SELECT a.*, u.name AS patient_name, u.email AS patient_email
    FROM appointments a
    JOIN doctors d ON a.doctor_id = d.id
    JOIN users u ON a.user_id = u.id
    WHERE d.user_id = ?
    ORDER BY a.date ASC
  `;

  db.query(sql, [userId], (err, results) => {
    if (err) {
      console.error(err);
      return res.status(500).json({ message: "Server error" });
    }
    res.status(200).json(results);
  });
});

app.post("/api/appointments", (req, res) => {
  const { user_id, doctor_id, date, time } = req.body;
  const normalizedTime = String(time || "").trim();

  if (!isPositiveInt(user_id) || !isPositiveInt(doctor_id) || !isValidDateInput(date) || !normalizedTime) {
    return res.status(400).json({ message: "Valid user_id, doctor_id, date, and time are required" });
  }

  const sql = "INSERT INTO appointments (user_id, doctor_id, date, time) VALUES (?, ?, ?, ?)";
  db.query(sql, [user_id, doctor_id, date, normalizedTime], (err, result) => {
    if (err) {
      console.error(err);
      if (err.code === "ER_NO_REFERENCED_ROW_2") {
        return res.status(400).json({ message: "Invalid user or doctor id" });
      }
      return res.status(500).json({ message: "Failed to book appointment" });
    }
    res.status(201).json({ message: "Appointment booked successfully", id: result.insertId });
  });
});

app.put("/api/appointments/:id/status", (req, res) => {
  const { id } = req.params;
  const { status } = req.body;
  const normalizedStatus = String(status || "").trim();

  if (!isPositiveInt(id)) {
    return res.status(400).json({ message: "Invalid appointment id" });
  }
  if (!ALLOWED_APPOINTMENT_STATUSES.has(normalizedStatus)) {
    return res.status(400).json({ message: "Invalid appointment status" });
  }

  const sql = "UPDATE appointments SET status = ? WHERE id = ?";
  db.query(sql, [normalizedStatus, id], (err, result) => {
    if (err) {
      console.error(err);
      return res.status(500).json({ message: "Failed to update status" });
    }
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Appointment not found" });
    }
    res.status(200).json({ message: "Appointment status updated" });
  });
});

app.get("/api/appointments/:userId", (req, res) => {
  const { userId } = req.params;

  if (!isPositiveInt(userId)) {
    return res.status(400).json({ message: "Invalid user id" });
  }

  const sql = `
    SELECT a.*, d.name AS doctor_name, d.specialty
    FROM appointments a
    JOIN doctors d ON a.doctor_id = d.id
    WHERE a.user_id = ?
    ORDER BY a.date DESC
  `;

  db.query(sql, [userId], (err, results) => {
    if (err) {
      console.error(err);
      return res.status(500).json({ message: "Server error" });
    }
    res.status(200).json(results);
  });
});

app.post("/api/reports", (req, res) => {
  const { user_id, file_name } = req.body;
  const normalizedFileName = String(file_name || "").trim();

  if (!isPositiveInt(user_id) || !normalizedFileName) {
    return res.status(400).json({ message: "Valid user_id and file_name are required" });
  }

  const sql = "INSERT INTO reports (user_id, file_name) VALUES (?, ?)";
  db.query(sql, [user_id, normalizedFileName], (err) => {
    if (err) {
      console.error(err);
      if (err.code === "ER_NO_REFERENCED_ROW_2") {
        return res.status(400).json({ message: "Invalid user id" });
      }
      return res.status(500).json({ message: "Failed to upload report" });
    }
    res.status(201).json({ message: "Report uploaded successfully", file_name: normalizedFileName });
  });
});

app.get("/api/reports/:userId", (req, res) => {
  const { userId } = req.params;

  if (!isPositiveInt(userId)) {
    return res.status(400).json({ message: "Invalid user id" });
  }

  db.query("SELECT * FROM reports WHERE user_id = ? ORDER BY upload_date DESC", [userId], (err, results) => {
    if (err) {
      console.error(err);
      return res.status(500).json({ message: "Server error" });
    }
    res.status(200).json(results);
  });
});

app.get("/api/doctor-reports/:userId", (req, res) => {
  const { userId } = req.params;

  if (!isPositiveInt(userId)) {
    return res.status(400).json({ message: "Invalid user id" });
  }

  const sql = `
    SELECT DISTINCT r.*, u.name AS patient_name, u.email AS patient_email
    FROM reports r
    JOIN users u ON r.user_id = u.id
    JOIN appointments a ON a.user_id = u.id
    JOIN doctors d ON a.doctor_id = d.id
    WHERE d.user_id = ?
    ORDER BY r.upload_date DESC
  `;

  db.query(sql, [userId], (err, results) => {
    if (err) {
      console.error(err);
      return res.status(500).json({ message: "Server error" });
    }
    res.status(200).json(results);
  });
});

app.put("/api/reports/:id/response", (req, res) => {
  const { id } = req.params;
  const { doctor_response } = req.body;
  const normalizedResponse = String(doctor_response || "").trim();

  if (!isPositiveInt(id)) {
    return res.status(400).json({ message: "Invalid report id" });
  }
  if (!normalizedResponse) {
    return res.status(400).json({ message: "Doctor response cannot be empty" });
  }

  const sql = "UPDATE reports SET status = 'Reviewed', doctor_response = ? WHERE id = ?";
  db.query(sql, [normalizedResponse, id], (err, result) => {
    if (err) {
      console.error(err);
      return res.status(500).json({ message: "Failed to add response" });
    }
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Report not found" });
    }
    res.status(200).json({ message: "Response submitted successfully" });
  });
});

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
