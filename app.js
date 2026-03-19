// ── Avon Park, FL coordinates ──
const LAT = 27.5953;
const LON = -81.5062;
const TZ_OFFSET = -5; // Eastern Standard Time (will adjust for DST)

// ── Astronomical Constants ──
const SYNODIC_MONTH = 29.53058867;
const KNOWN_NEW_MOON = new Date(Date.UTC(2000, 0, 6, 18, 14, 0));
const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;

// ── DST check for Eastern US ──
function isDST(date) {
  // US DST: second Sunday of March to first Sunday of November
  const year = date.getFullYear();
  const marchSecondSunday = new Date(year, 2, 1);
  marchSecondSunday.setDate(1 + ((7 - marchSecondSunday.getDay()) % 7) + 7);
  const novFirstSunday = new Date(year, 10, 1);
  novFirstSunday.setDate(1 + ((7 - novFirstSunday.getDay()) % 7));
  return date >= marchSecondSunday && date < novFirstSunday;
}

function getLocalOffset(date) {
  return isDST(date) ? -4 : -5;
}

// ── Star background ──
function createStars() {
  const container = document.getElementById('stars');
  for (let i = 0; i < 140; i++) {
    const star = document.createElement('div');
    star.className = 'star';
    const size = Math.random() * 2.5 + 0.5;
    star.style.width = size + 'px';
    star.style.height = size + 'px';
    star.style.left = Math.random() * 100 + '%';
    star.style.top = Math.random() * 100 + '%';
    star.style.setProperty('--duration', (Math.random() * 3 + 2) + 's');
    star.style.animationDelay = Math.random() * 5 + 's';
    container.appendChild(star);
  }
}

// ── Solar calculations (Meeus simplified) ──
function julianDay(date) {
  return date.getTime() / 86400000 + 2440587.5;
}

function solarDeclination(jd) {
  const n = jd - 2451545.0;
  const L = (280.460 + 0.9856474 * n) % 360;
  const g = ((357.528 + 0.9856003 * n) % 360) * DEG;
  const lambda = (L + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * DEG;
  const epsilon = 23.439 * DEG;
  return Math.asin(Math.sin(epsilon) * Math.sin(lambda));
}

function equationOfTime(jd) {
  const n = jd - 2451545.0;
  const L = ((280.460 + 0.9856474 * n) % 360) * DEG;
  const g = ((357.528 + 0.9856003 * n) % 360) * DEG;
  const lambda = L + 1.915 * DEG * Math.sin(g) + 0.020 * DEG * Math.sin(2 * g);
  const epsilon = 23.439 * DEG;
  const RA = Math.atan2(Math.cos(epsilon) * Math.sin(lambda), Math.cos(lambda));
  let eot = (L - RA) * RAD;
  // Normalize to -180..180
  while (eot > 180) eot -= 360;
  while (eot < -180) eot += 360;
  return eot * 4; // minutes
}

function sunriseSunset(date, lat, lon, zenith) {
  const jd = julianDay(date);
  const decl = solarDeclination(jd);
  const latRad = lat * DEG;

  const cosH = (Math.cos(zenith * DEG) - Math.sin(latRad) * Math.sin(decl))
             / (Math.cos(latRad) * Math.cos(decl));

  if (cosH > 1) return { rise: null, set: null }; // never rises
  if (cosH < -1) return { rise: null, set: null }; // never sets

  const H = Math.acos(cosH) * RAD; // degrees
  const eot = equationOfTime(jd);

  // Solar noon in minutes from midnight UTC
  const solarNoon = 720 - 4 * lon - eot;
  const offset = getLocalOffset(date) * 60;

  const riseMinutes = solarNoon - H * 4 + offset;
  const setMinutes = solarNoon + H * 4 + offset;

  return {
    rise: minutesToTime(riseMinutes),
    set: minutesToTime(setMinutes),
    riseMin: riseMinutes,
    setMin: setMinutes,
  };
}

function minutesToTime(m) {
  m = ((m % 1440) + 1440) % 1440;
  const hours = Math.floor(m / 60);
  const mins = Math.round(m % 60);
  const ampm = hours >= 12 ? 'PM' : 'AM';
  const h = hours % 12 || 12;
  return `${h}:${mins.toString().padStart(2, '0')} ${ampm}`;
}

function minutesToDuration(m) {
  const hours = Math.floor(m / 60);
  const mins = Math.round(m % 60);
  return `${hours}h ${mins}m`;
}

// ── Moon calculations ──
function getMoonAge(date) {
  const diff = date.getTime() - KNOWN_NEW_MOON.getTime();
  const days = diff / 86400000;
  return ((days % SYNODIC_MONTH) + SYNODIC_MONTH) % SYNODIC_MONTH;
}

function getMoonIllumination(age) {
  return (1 - Math.cos((age / SYNODIC_MONTH) * 2 * Math.PI)) / 2;
}

function getMoonPhase(age) {
  const f = age / SYNODIC_MONTH;
  if (f < 0.0625) return { name: 'New Moon', emoji: '\u{1F311}' };
  if (f < 0.1875) return { name: 'Waxing Crescent', emoji: '\u{1F312}' };
  if (f < 0.3125) return { name: 'First Quarter', emoji: '\u{1F313}' };
  if (f < 0.4375) return { name: 'Waxing Gibbous', emoji: '\u{1F314}' };
  if (f < 0.5625) return { name: 'Full Moon', emoji: '\u{1F315}' };
  if (f < 0.6875) return { name: 'Waning Gibbous', emoji: '\u{1F316}' };
  if (f < 0.8125) return { name: 'Last Quarter', emoji: '\u{1F317}' };
  if (f < 0.9375) return { name: 'Waning Crescent', emoji: '\u{1F318}' };
  return { name: 'New Moon', emoji: '\u{1F311}' };
}

function getNextPhaseDate(now, targetFraction) {
  const currentAge = getMoonAge(now);
  const targetAge = targetFraction * SYNODIC_MONTH;
  let daysUntil = targetAge - currentAge;
  if (daysUntil <= 0) daysUntil += SYNODIC_MONTH;
  return new Date(now.getTime() + daysUntil * 86400000);
}

function getMoonDistance(age) {
  const anomalisticAge = (age / 27.5545) * 2 * Math.PI;
  return Math.round(384400 - 23600 * Math.cos(anomalisticAge));
}

function getMoonZodiac(date) {
  const SIDEREAL_MONTH = 27.321661;
  const KNOWN_ARIES_ENTRY = new Date(Date.UTC(2000, 0, 9, 0, 0, 0));
  const diff = (date.getTime() - KNOWN_ARIES_ENTRY.getTime()) / 86400000;
  const position = ((diff % SIDEREAL_MONTH) + SIDEREAL_MONTH) % SIDEREAL_MONTH;
  const signIndex = Math.floor((position / SIDEREAL_MONTH) * 12);
  const signs = [
    '\u2648 Aries', '\u2649 Taurus', '\u264A Gemini', '\u264B Cancer',
    '\u264C Leo', '\u264D Virgo', '\u264E Libra', '\u264F Scorpio',
    '\u2650 Sagittarius', '\u2651 Capricorn', '\u2652 Aquarius', '\u2653 Pisces'
  ];
  return signs[signIndex % 12];
}

// ── Moon position (altitude & azimuth) for a given location ──
function getMoonPosition(date, lat, lon) {
  // Simplified lunar position using Meeus
  const jd = julianDay(date);
  const T = (jd - 2451545.0) / 36525.0;

  // Moon's mean longitude
  const Lp = (218.3165 + 481267.8813 * T) % 360;
  // Moon's mean anomaly
  const M = (134.9634 + 477198.8676 * T) % 360;
  // Moon's mean elongation
  const D = (297.8502 + 445267.1115 * T) % 360;
  // Moon's argument of latitude
  const F = (93.2720 + 483202.0175 * T) % 360;

  const MRad = M * DEG;
  const DRad = D * DEG;
  const FRad = F * DEG;

  // Sun's mean anomaly
  const Ms = ((357.5291 + 35999.0503 * T) % 360) * DEG;

  // Ecliptic longitude
  let eclLon = Lp
    + 6.289 * Math.sin(MRad)
    + 1.274 * Math.sin(2 * DRad - MRad)
    + 0.658 * Math.sin(2 * DRad)
    + 0.214 * Math.sin(2 * MRad)
    - 0.186 * Math.sin(Ms)
    - 0.114 * Math.sin(2 * FRad);

  // Ecliptic latitude
  let eclLat = 5.128 * Math.sin(FRad)
    + 0.281 * Math.sin(MRad + FRad)
    + 0.278 * Math.sin(MRad - FRad);

  eclLon = eclLon * DEG;
  eclLat = eclLat * DEG;

  const epsilon = 23.439 * DEG;

  // Equatorial coordinates
  const sinRA = Math.sin(eclLon) * Math.cos(epsilon) - Math.tan(eclLat) * Math.sin(epsilon);
  const cosRA = Math.cos(eclLon);
  let RA = Math.atan2(sinRA, cosRA);

  const decl = Math.asin(
    Math.sin(eclLat) * Math.cos(epsilon) +
    Math.cos(eclLat) * Math.sin(epsilon) * Math.sin(eclLon)
  );

  // Greenwich Sidereal Time
  const GMST = (280.46061837 + 360.98564736629 * (jd - 2451545.0)) % 360;
  const LST = (GMST + lon) * DEG;

  // Hour angle
  const HA = LST - RA;

  const latRad = lat * DEG;

  // Altitude
  const sinAlt = Math.sin(latRad) * Math.sin(decl) +
    Math.cos(latRad) * Math.cos(decl) * Math.cos(HA);
  const altitude = Math.asin(sinAlt) * RAD;

  // Azimuth
  const cosAz = (Math.sin(decl) - Math.sin(latRad) * sinAlt) /
    (Math.cos(latRad) * Math.cos(Math.asin(sinAlt)));
  let azimuth = Math.acos(Math.max(-1, Math.min(1, cosAz))) * RAD;
  if (Math.sin(HA) > 0) azimuth = 360 - azimuth;

  return { altitude, azimuth, RA: RA * RAD, decl: decl * RAD };
}

// ── Approximate moonrise/moonset ──
function getMoonRiseSet(date, lat, lon) {
  // Search for when the moon crosses 0 altitude
  // Check every 10 minutes throughout the day
  const dayStart = new Date(date);
  dayStart.setHours(0, 0, 0, 0);

  let riseTime = null;
  let setTime = null;
  let riseAz = 0;
  let setAz = 0;
  let prevAlt = getMoonPosition(dayStart, lat, lon).altitude;

  for (let m = 10; m <= 1440; m += 10) {
    const t = new Date(dayStart.getTime() + m * 60000);
    const pos = getMoonPosition(t, lat, lon);

    if (prevAlt <= 0 && pos.altitude > 0 && !riseTime) {
      riseTime = t;
      riseAz = pos.azimuth;
    }
    if (prevAlt > 0 && pos.altitude <= 0 && !setTime) {
      setTime = t;
      setAz = pos.azimuth;
    }

    prevAlt = pos.altitude;
  }

  return { riseTime, setTime, riseAz, setAz };
}

function azimuthToCompass(az) {
  const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE',
                'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  return dirs[Math.round(az / 22.5) % 16];
}

// ── Draw moon on canvas ──
function drawMoon(canvas, age) {
  const ctx = canvas.getContext('2d');
  const cx = canvas.width / 2;
  const cy = canvas.height / 2;
  const r = 95;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const glow = ctx.createRadialGradient(cx, cy, r * 0.8, cx, cy, r * 1.6);
  glow.addColorStop(0, 'rgba(200, 210, 240, 0.08)');
  glow.addColorStop(1, 'rgba(200, 210, 240, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = '#1a1d2e';
  ctx.fill();

  const phase = age / SYNODIC_MONTH;

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();

  ctx.beginPath();
  if (phase <= 0.5) {
    ctx.arc(cx, cy, r, -Math.PI / 2, Math.PI / 2, false);
    const tx = r * Math.cos(phase * 2 * Math.PI);
    ctx.ellipse(cx, cy, Math.abs(tx), r, 0, Math.PI / 2, -Math.PI / 2, tx > 0);
  } else {
    ctx.arc(cx, cy, r, Math.PI / 2, -Math.PI / 2, false);
    const tx = r * Math.cos(phase * 2 * Math.PI);
    ctx.ellipse(cx, cy, Math.abs(tx), r, 0, -Math.PI / 2, Math.PI / 2, tx <= 0);
  }
  ctx.closePath();

  const litGrad = ctx.createRadialGradient(cx - 20, cy - 20, 10, cx, cy, r);
  litGrad.addColorStop(0, '#e8e4d8');
  litGrad.addColorStop(0.5, '#d4cfc0');
  litGrad.addColorStop(1, '#b8b3a4');
  ctx.fillStyle = litGrad;
  ctx.fill();
  ctx.restore();

  // Craters
  const craters = [
    { x: 0.2, y: -0.3, s: 0.12, o: 0.12 },
    { x: -0.15, y: 0.25, s: 0.18, o: 0.1 },
    { x: 0.35, y: 0.1, s: 0.09, o: 0.14 },
    { x: -0.3, y: -0.15, s: 0.14, o: 0.08 },
    { x: 0.05, y: 0.4, s: 0.1, o: 0.11 },
    { x: -0.1, y: -0.05, s: 0.22, o: 0.06 },
    { x: 0.3, y: -0.35, s: 0.07, o: 0.13 },
  ];
  craters.forEach(c => {
    ctx.beginPath();
    ctx.arc(cx + c.x * r, cy + c.y * r, c.s * r, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(80, 75, 65, ${c.o})`;
    ctx.fill();
  });

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(180, 190, 220, 0.15)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

// ── Format helpers ──
function formatDate(date) {
  return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

function formatTime12(date) {
  let h = date.getHours();
  const m = date.getMinutes();
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${m.toString().padStart(2, '0')} ${ampm}`;
}

function daysUntil(from, to) {
  const diff = Math.ceil((to.getTime() - from.getTime()) / 86400000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  return `In ${diff} days`;
}

// ── Celestial events for 2026 (Avon Park specific notes) ──
function getCelestialEvents() {
  return [
    {
      date: new Date(2026, 2, 20),
      name: 'March Equinox',
      description: 'Equal day and night. ~12h 7m of daylight in Avon Park.',
      icon: '\u2600\uFE0F'
    },
    {
      date: new Date(2026, 2, 28),
      name: 'Penumbral Lunar Eclipse',
      description: 'Visible from Avon Park! Watch for subtle dimming of the full moon. Starts around 10 PM ET.',
      icon: '\u{1F311}'
    },
    {
      date: new Date(2026, 3, 21),
      name: 'Lyrids Meteor Shower Peak',
      description: 'Up to 18/hr. Best after midnight facing east. Drive to Kissimmee Prairie for darkest skies.',
      icon: '\u2604\uFE0F'
    },
    {
      date: new Date(2026, 4, 5),
      name: 'Eta Aquariids Meteor Shower Peak',
      description: 'Up to 50/hr from Halley\'s Comet debris. Best 3-5 AM, look east. Great from FL\'s latitude.',
      icon: '\u2604\uFE0F'
    },
    {
      date: new Date(2026, 5, 20),
      name: 'June Solstice',
      description: 'Longest day: ~13h 52m of daylight in Avon Park. Sunset after 8:20 PM.',
      icon: '\u2600\uFE0F'
    },
    {
      date: new Date(2026, 7, 12),
      name: 'Perseids Meteor Shower Peak',
      description: 'Best shower of the year. Up to 100/hr after midnight. Summer storms may affect viewing.',
      icon: '\u2604\uFE0F'
    },
    {
      date: new Date(2026, 7, 12),
      name: 'Total Lunar Eclipse',
      description: 'Partially visible from Avon Park near moonrise. Look east-southeast at dusk.',
      icon: '\u{1F311}'
    },
    {
      date: new Date(2026, 8, 22),
      name: 'September Equinox',
      description: 'Equal day and night again. Hurricane season still active \u2014 watch weather.',
      icon: '\u{1F342}'
    },
    {
      date: new Date(2026, 9, 20),
      name: 'Orionids Meteor Shower Peak',
      description: 'Up to 20/hr. Dry season starting \u2014 clearer skies for viewing from Avon Park.',
      icon: '\u2604\uFE0F'
    },
    {
      date: new Date(2026, 11, 13),
      name: 'Geminids Meteor Shower Peak',
      description: 'King of meteor showers, up to 150/hr! Best FL viewing month. Peak around 2 AM, look south.',
      icon: '\u2604\uFE0F'
    },
    {
      date: new Date(2026, 11, 21),
      name: 'December Solstice',
      description: 'Shortest day: ~10h 33m of daylight. Excellent stargazing season for Avon Park.',
      icon: '\u2744\uFE0F'
    },
  ];
}

// ── Planet visibility (Avon Park specific for 2026) ──
function getPlanetVisibility(date) {
  const month = date.getMonth();
  return [
    {
      name: 'Mercury',
      icon: '\u{1FA90}',
      visible: [2, 5, 9].includes(month),
      note: month === 2 ? 'Low in the west after sunset' : 'Too close to the Sun',
      direction: month === 2 ? 'Look W, ~10\u00B0 above horizon at 7:30 PM' : '',
    },
    {
      name: 'Venus',
      icon: '\u2728',
      visible: [0, 1, 2, 3, 10, 11].includes(month),
      note: [0, 1, 2, 3].includes(month) ? 'Brilliant evening star' : 'Morning star before dawn',
      direction: [0, 1, 2].includes(month) ? 'Look W after sunset, mag -4.0' : 'Look E before sunrise',
    },
    {
      name: 'Mars',
      icon: '\u{1F534}',
      visible: [0, 1, 2, 3, 4, 11].includes(month),
      note: [0, 1, 2].includes(month) ? 'Bright in the evening sky' : 'Fading',
      direction: [0, 1, 2].includes(month) ? 'High in the S-SW sky after sunset' : '',
    },
    {
      name: 'Jupiter',
      icon: '\u{1F7E0}',
      visible: [0, 1, 2, 5, 6, 7, 8, 9, 10, 11].includes(month),
      note: [0, 1, 2].includes(month) ? 'Bright in the evening sky' : 'Rising later at night',
      direction: [0, 1, 2].includes(month) ? 'Look SW, bright and unmistakable' : 'Visible after midnight',
    },
    {
      name: 'Saturn',
      icon: '\u{1FA90}',
      visible: [3, 4, 5, 6, 7, 8, 9].includes(month),
      note: [6, 7, 8].includes(month) ? 'Well-placed for observation' : 'Low in the morning sky',
      direction: [6, 7, 8].includes(month) ? 'Look S after 10 PM, steady golden glow' : 'Low in the E before dawn',
    },
  ];
}

// ── Render functions ──
function renderSunInfo(now) {
  const sun = sunriseSunset(now, LAT, LON, 90.833); // standard sunrise/sunset
  const astro = sunriseSunset(now, LAT, LON, 108);  // astronomical twilight

  document.getElementById('sunrise').textContent = sun.rise || '--';
  document.getElementById('sunset').textContent = sun.set || '--';
  document.getElementById('astro-twilight').textContent = astro.set ? `Ends ${astro.set}` : '--';

  if (sun.riseMin != null && sun.setMin != null) {
    const daylight = sun.setMin - sun.riseMin;
    document.getElementById('daylight').textContent = minutesToDuration(daylight);
  }
}

function renderMoonInfo(now) {
  const age = getMoonAge(now);
  const phase = getMoonPhase(age);
  const illumination = getMoonIllumination(age);
  const distance = getMoonDistance(age);
  const zodiac = getMoonZodiac(now);

  document.getElementById('current-date').textContent =
    now.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })
    + (isDST(now) ? ' (EDT)' : ' (EST)');
  document.getElementById('phase-name').textContent = `${phase.emoji} ${phase.name}`;
  document.getElementById('illumination').textContent = `${(illumination * 100).toFixed(1)}%`;
  document.getElementById('moon-age').textContent = `${age.toFixed(1)} days`;
  document.getElementById('moon-distance').textContent = `${distance.toLocaleString()} km`;
  document.getElementById('moon-zodiac').textContent = zodiac;

  drawMoon(document.getElementById('moon-canvas'), age);
}

function renderMoonLocal(now) {
  const pos = getMoonPosition(now, LAT, LON);
  const riseSet = getMoonRiseSet(now, LAT, LON);

  // Moonrise
  if (riseSet.riseTime) {
    document.getElementById('moonrise').textContent = formatTime12(riseSet.riseTime);
    document.getElementById('moonrise-dir').textContent = azimuthToCompass(riseSet.riseAz) + ` (${Math.round(riseSet.riseAz)}\u00B0)`;
  } else {
    document.getElementById('moonrise').textContent = 'No rise today';
    document.getElementById('moonrise-dir').textContent = '';
  }

  // Moonset
  if (riseSet.setTime) {
    document.getElementById('moonset').textContent = formatTime12(riseSet.setTime);
    document.getElementById('moonset-dir').textContent = azimuthToCompass(riseSet.setAz) + ` (${Math.round(riseSet.setAz)}\u00B0)`;
  } else {
    document.getElementById('moonset').textContent = 'No set today';
    document.getElementById('moonset-dir').textContent = '';
  }

  // Current altitude
  document.getElementById('moon-altitude').textContent = `${pos.altitude.toFixed(1)}\u00B0`;
  document.getElementById('moon-above').textContent = pos.altitude > 0
    ? 'Above horizon \u2713' : 'Below horizon';

  // Current azimuth
  document.getElementById('moon-azimuth').textContent = `${pos.azimuth.toFixed(1)}\u00B0`;
  document.getElementById('moon-compass').textContent = azimuthToCompass(pos.azimuth);
}

function renderUpcomingPhases(now) {
  const phases = [
    { fraction: 0,    name: 'New Moon',      emoji: '\u{1F311}' },
    { fraction: 0.25, name: 'First Quarter', emoji: '\u{1F313}' },
    { fraction: 0.5,  name: 'Full Moon',     emoji: '\u{1F315}' },
    { fraction: 0.75, name: 'Last Quarter',  emoji: '\u{1F317}' },
  ];

  const upcoming = phases.map(p => ({
    ...p,
    date: getNextPhaseDate(now, p.fraction),
  })).sort((a, b) => a.date - b.date);

  const grid = document.getElementById('phases-grid');
  grid.innerHTML = upcoming.map(p => `
    <div class="phase-card">
      <div class="phase-icon">${p.emoji}</div>
      <div class="phase-label">${p.name}</div>
      <div class="phase-date">${formatDate(p.date)}</div>
      <div class="phase-countdown">${daysUntil(now, p.date)}</div>
    </div>
  `).join('');
}

function renderCelestialEvents(now) {
  const events = getCelestialEvents().filter(e => e.date >= now);
  const list = document.getElementById('events-list');

  list.innerHTML = events.slice(0, 8).map(e => `
    <div class="event-item">
      <div class="event-icon">${e.icon}</div>
      <div class="event-details">
        <div class="event-name">${e.name}</div>
        <div class="event-description">${e.description}</div>
      </div>
      <div class="event-date">
        ${formatDate(e.date)}
        <span class="countdown">${daysUntil(now, e.date)}</span>
      </div>
    </div>
  `).join('');
}

function renderPlanets(now) {
  const planets = getPlanetVisibility(now);
  const grid = document.getElementById('planets-grid');

  grid.innerHTML = planets.map(p => `
    <div class="planet-card">
      <div class="planet-icon">${p.icon}</div>
      <div class="planet-name">${p.name}</div>
      <div class="planet-status ${p.visible ? 'visible' : 'not-visible'}">
        ${p.visible ? '\u2713 Visible' : '\u2717 Not visible'}
      </div>
      <div class="planet-status" style="margin-top:0.3rem">${p.note}</div>
      ${p.direction ? `<div class="planet-direction">${p.direction}</div>` : ''}
    </div>
  `).join('');
}

// ── Init ──
function init() {
  createStars();
  const now = new Date();
  renderSunInfo(now);
  renderMoonInfo(now);
  renderMoonLocal(now);
  renderUpcomingPhases(now);
  renderCelestialEvents(now);
  renderPlanets(now);
}

init();
