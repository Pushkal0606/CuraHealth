# CuraHealth

CuraHealth is a web platform for patients and doctors to manage appointments, reports, and profiles with map-based doctor discovery.

## Features

- Role-based authentication for `patient` and `doctor`
- Doctor discovery page with:
  - Search by doctor name/specialty
  - Filter by city, specialty, and availability
  - Sort by rating/experience/name
  - Grid and map views
- Accurate doctor location mapping using:
  - Clinic/hospital address
  - Latitude/longitude map marker support
- Appointment booking with date and time slot selection
- Smart slot recommendation based on current time/date
- Doctor dashboard for:
  - Profile updates (specialty, city, clinic address, coordinates)
  - Appointment management (Accept/Decline/Complete)
  - Patient report review and response
- Patient reports page with appointment and report history
- Health Passport page for consolidated patient health information
- Toast-based UX notifications and protected route logic

## Tech Stack

- Frontend: HTML, CSS, Vanilla JavaScript
- Backend: Node.js, Express
- Database: MySQL (`mysql2`)
- Mapping: Leaflet + OpenStreetMap tiles

## Project Structure

```text
e:\Projects
|- P1/                 # Frontend pages and JS
|  |- index.html
|  |- signup.html
|  |- login.html
|  |- doctors.html
|  |- doctor_dashboard.html
|  |- settings.html
|  |- reports.html
|  |- health_passport.html
|  |- js/
|  \- css/
\- backend/            # Node/Express API
   |- server.js
   |- config/db.js
   \- .env
```

## Setup and Run

1. Configure backend environment in `backend/.env` with your MySQL settings.
2. Install backend dependencies:
   - `cd backend`
   - `npm install`
3. Start backend:
   - `npm start`
4. Start frontend (example):
   - `cd ..\P1`
   - `python -m http.server 5501`
5. Open:
   - Frontend: `http://localhost:5501/index.html`
   - Backend API: `http://localhost:5000`

## User Manual

### Patient User Manual

1. Sign Up and Login
   - Open `signup.html`.
   - Select `Patient`.
   - Enter name, email, and password.
   - Login from `login.html`.

2. Find Doctors
   - Go to `Find Doctors`.
   - Use search bar for doctor name/specialty.
   - Use chips/dropdowns for city, specialty, availability, and sorting.
   - Switch between `Grid` and `Map` view.

3. Understand Doctor Location
   - In list/map popup, clinic location is shown as address (or city fallback).
   - In map view, marker points to exact coordinates when doctor has set them.

4. Book Appointment
   - Click `Book` / `Book Appointment`.
   - Pick date and slot.
   - Optional: use recommended slot.
   - Confirm booking.

5. View Reports
   - Open `My Reports`.
   - Track appointment status and report responses from doctors.

6. Health Passport
   - Open `Health Passport`.
   - Review summary cards, vaccination, allergies, conditions, and recent activity.

7. Account Settings
   - Open `Settings`.
   - Update name/email/password.

### Doctor User Manual

1. Sign Up and Login
   - Open `signup.html`.
   - Select `Doctor`.
   - Enter name, email, password.
   - Fill professional/location details:
     - Specialty
     - City
     - Exact clinic/hospital address and/or map coordinates
   - Optional: click on map or use current location to set lat/lng.
   - Login from `login.html`.

2. Manage Profile
   - Open `doctor_dashboard.html`.
   - Update:
     - Specialty
     - City
     - Clinic/hospital address
     - Latitude/Longitude via map picker
   - Click `Update Profile`.

3. Handle Appointments
   - In `Patient Appointments`, review incoming bookings.
   - Use action buttons:
     - `Accept`
     - `Decline`
     - `Complete`

4. Review Patient Reports
   - In `Patient Reports Review`, read submitted report details.
   - Add doctor response and save.

## Location Accuracy Notes

- Doctor map position priority:
  1. Saved `latitude` + `longitude`
  2. Geocoded clinic address + city
  3. City-level fallback
- For best patient navigation, doctors should always set both address and coordinates.

## API Highlights

- `POST /api/auth/signup`
- `POST /api/auth/login`
- `PUT /api/users/:id`
- `GET /api/doctors`
- `PUT /api/doctors/:userId`
- `POST /api/appointments`
- `GET /api/appointments/:userId`
- `GET /api/doctor-appointments/:userId`
- `GET /api/doctor-reports/:userId`
- `PUT /api/reports/:id/respond`

