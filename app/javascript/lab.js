const setupRidesSimulation = () => {
  const root = document.querySelector('[data-rides-simulation]');
  if (!root) return;
  const canvas = root.querySelector('[data-rides-canvas]');
  const context = canvas.getContext('2d');
  const tileLayer = root.querySelector('[data-rides-tiles]');
  const servicePanel = document.querySelector('[data-service-load]');
  const stopButton = root.querySelector('[data-rides-stop]');
  const serviceProfiles = {
    users: { multiplier: 4.2, latency: 42, color: '#9d86ff' }, pricing: { multiplier: 7.8, latency: 68, color: '#f9e71c' },
    rides: { multiplier: 11.5, latency: 84, color: '#ff8c42' }, dispatch: { multiplier: 14.2, latency: 112, color: '#ff3f9b' },
    cancels: { eventDriven: true, latency: 76, color: '#ff5278' },
    payments: { multiplier: 2.8, latency: 146, color: '#6ca8ff' },
    notifications: { multiplier: 3.7, latency: 55, color: '#c89cff' },
    resources: { eventDriven: true, latency: 91, color: '#8ad6a3' },
  };
  const serviceHistories = Object.fromEntries(Object.keys(serviceProfiles).map((name) => [name, Array(60).fill(0)]));
  const serviceRunningStats = Object.fromEntries(Object.keys(serviceProfiles).map((name) => [name, { events: 0, elapsed: 0, latencyTotal: 0, latencySamples: 0 }]));
  const overloadProfiles = { rides: 2.0, dispatch: 3.8, payments: 2.4 };
  let lastServiceSample = 0;
  const pendingServiceEvents = { cancels: 0, resources: 0 };
  const controls = { load: 65, supply: 72, cancel: 8 };
  const standardRouteDefinitions = [
    [[-122.4324, 37.7692], [-122.4262, 37.7767], [-122.4087, 37.7878]],
    [[-122.4145, 37.7846], [-122.4208, 37.7794], [-122.4472, 37.7684]],
    [[-122.4501, 37.7811], [-122.4392, 37.7743], [-122.4161, 37.7668]],
    [[-122.4017, 37.7891], [-122.4078, 37.7818], [-122.4275, 37.7617]],
    [[-122.4213, 37.7582], [-122.4148, 37.7649], [-122.4042, 37.7785]],
    [[-122.4466, 37.7598], [-122.4347, 37.7631], [-122.4183, 37.7871]],
    [[-122.4074, 37.7712], [-122.4167, 37.7725], [-122.4396, 37.7890]],
    [[-122.4334, 37.7910], [-122.4254, 37.7850], [-122.3977, 37.7780]],
  ];
  const hotspotCenters = { concert: [-122.3878, 37.7680] };
  const hotspotPickups = {
    concert: [[-122.3878, 37.7680], [-122.3884, 37.7686], [-122.3871, 37.7675]],
  };
  let selectedScenario = 'steady';
  let trips = [];
  const routeCaches = {};
  let startTime = 0;
  let animation;
  let isTestRunning = false;
  let completedRides = 0;
  let cancelledRides = 0;
  let previousVisibleTripCount = 0;
  let cancellationMarkers = [];
  let width;
  let height;
  let mapCenterX;
  let mapCenterY;
  const zoom = 13;
  const worldSize = 256 * (2 ** zoom);
  const phases = [{ name: 'Ramp', end: 12 }, { name: 'Soak', end: 30 }, { name: 'Recovery', end: 42 }];

  const worldPoint = ([longitude, latitude]) => {
    const radians = latitude * Math.PI / 180;
    return [((longitude + 180) / 360) * worldSize, (1 - Math.log(Math.tan(radians) + 1 / Math.cos(radians)) / Math.PI) / 2 * worldSize];
  };
  const screenPoint = (coordinate) => { const [x, y] = worldPoint(coordinate); return [x - mapCenterX + width / 2, y - mapCenterY + height / 2]; };

  const renderSanFranciscoMap = () => {
    const tileSize = 256; const scale = 2 ** zoom;
    const longitude = -122.4194; const latitude = 37.7749;
    const centerX = ((longitude + 180) / 360) * scale;
    const radians = latitude * Math.PI / 180;
    const centerY = (1 - Math.log(Math.tan(radians) + 1 / Math.cos(radians)) / Math.PI) / 2 * scale;
    const tilesAcross = Math.ceil(width / tileSize) + 2; const tilesDown = Math.ceil(height / tileSize) + 2;
    const startX = Math.floor(centerX - tilesAcross / 2); const startY = Math.floor(centerY - tilesDown / 2);
    const offsetX = width / 2 - (centerX - startX) * tileSize; const offsetY = height / 2 - (centerY - startY) * tileSize;
    [mapCenterX, mapCenterY] = worldPoint([longitude, latitude]); tileLayer.replaceChildren();
    for (let y = 0; y < tilesDown; y += 1) for (let x = 0; x < tilesAcross; x += 1) {
      const image = document.createElement('img');
      image.alt = '';
      image.decoding = 'async';
      image.referrerPolicy = 'strict-origin-when-cross-origin';
      image.src = `https://tile.openstreetmap.org/${zoom}/${startX + x}/${startY + y}.png`;
      image.style.left = `${offsetX + x * tileSize}px`;
      image.style.top = `${offsetY + y * tileSize}px`;
      tileLayer.appendChild(image);
    }
  };

  const resize = () => {
    const bounds = canvas.getBoundingClientRect();
    const ratio = Math.min(devicePixelRatio || 1, 2);
    width = bounds.width; height = bounds.height;
    canvas.width = width * ratio; canvas.height = height * ratio;
    context.setTransform(ratio, 0, 0, ratio, 0, 0); renderSanFranciscoMap();
  };
  const definitionsForScenario = () => {
    if (selectedScenario === 'steady' || selectedScenario === 'overload') return standardRouteDefinitions;
    return standardRouteDefinitions.map(([driver, _rider, dropoff], index) => [driver, hotspotPickups[selectedScenario][index % 3], dropoff]);
  };
  const loadRoutes = () => {
    if (routeCaches[selectedScenario]) return routeCaches[selectedScenario];
    const routeDefinitions = definitionsForScenario();
    routeCaches[selectedScenario] = Promise.all(routeDefinitions.map(async (definition) => {
      const coordinates = definition.map((point) => point.join(',')).join(';');
      const response = await fetch(`https://router.project-osrm.org/route/v1/driving/${coordinates}?steps=true&overview=false&geometries=geojson`);
      if (!response.ok) throw new Error('Street routing unavailable');
      const data = await response.json();
      if (data.code !== 'Ok') throw new Error('No street route found');
      const pickupRoute = data.routes[0].legs[0].steps.flatMap((step) => step.geometry.coordinates);
      const dropoffRoute = data.routes[0].legs[1].steps.flatMap((step) => step.geometry.coordinates);
      return { route: [...pickupRoute, ...dropoffRoute.slice(1)], pickupIndex: pickupRoute.length - 1, rider: definition[1] };
    }));
    return routeCaches[selectedScenario];
  };
  const configureTrips = (routes, factor) => {
    const driverCount = Math.max(1, Math.round((80 + controls.load * factor) * Math.max(0.75, controls.supply / 100)));
    trips = Array.from({ length: driverCount }, (_value, index) => {
      const source = routes[index % routes.length];
      const routeIndex = (Math.floor(index / routes.length) * 13 + index * 3) % Math.max(1, source.pickupIndex - 1);
      const cancellationWindow = Math.max(1, source.pickupIndex - routeIndex);
      return { ...source, hasDriver: true, hasRider: true, routeIndex, progress: (index % 7) / 7, pickedUp: false, complete: false, speed: 0.58 + Math.random() * 0.5, riderOffset: (index % 9) - 4, willCancel: Math.random() * 100 < controls.cancel, cancelAt: routeIndex + Math.max(1, Math.floor(cancellationWindow * (0.25 + Math.random() * 0.5))), newRiderAt: 0 };
    });
  };
  const resetRider = (trip, routeIndex = 0) => {
    trip.hasRider = true; trip.pickedUp = false; trip.willCancel = Math.random() * 100 < controls.cancel;
    const cancellationWindow = Math.max(1, trip.pickupIndex - routeIndex);
    trip.cancelAt = routeIndex + Math.max(1, Math.floor(cancellationWindow * (0.25 + Math.random() * 0.5)));
  };
  const drawRider = (trip) => {
    const [baseX, baseY] = screenPoint(trip.rider); const x = baseX + trip.riderOffset * 1.4; const y = baseY + (trip.riderOffset % 3) * 2; context.fillStyle = '#2388ff'; context.strokeStyle = 'white'; context.lineWidth = 1.2;
    context.beginPath(); context.arc(x, y - 3.2, 2.4, 0, Math.PI * 2); context.fill(); context.stroke();
    context.beginPath(); context.roundRect(x - 2.6, y - 0.7, 5.2, 6.2, 2); context.fill(); context.stroke();
  };
  const drawVehicle = (trip, elapsed) => {
    if (!trip.hasRider && elapsed >= trip.newRiderAt) resetRider(trip, trip.routeIndex);
    const current = screenPoint(trip.route[trip.routeIndex]); const next = screenPoint(trip.route[Math.min(trip.routeIndex + 1, trip.route.length - 1)]);
    const dx = next[0] - current[0]; const dy = next[1] - current[1]; const distance = Math.max(0.1, Math.hypot(dx, dy));
    trip.progress += trip.speed / distance;
    if (trip.progress >= 1) {
      trip.routeIndex += 1; trip.progress = 0;
      if (!trip.pickedUp && trip.hasRider && trip.willCancel && trip.routeIndex >= trip.cancelAt && trip.routeIndex < trip.pickupIndex) {
        cancelledRides += 1; pendingServiceEvents.cancels += 1; cancellationMarkers.push({ coordinate: trip.rider, createdAt: elapsed });
        trip.hasRider = false; trip.willCancel = false; trip.newRiderAt = elapsed + 0.8;
      }
      if (trip.routeIndex >= trip.pickupIndex && trip.hasRider) trip.pickedUp = true;
      if (trip.routeIndex >= trip.route.length - 1) { completedRides += 1; trip.routeIndex = 0; trip.progress = 0; resetRider(trip); }
    }
    const x = current[0] + dx * trip.progress; const y = current[1] + dy * trip.progress; const angle = Math.atan2(dy, dx);
    if (!trip.pickedUp && trip.hasRider) { context.strokeStyle = 'rgba(35,136,255,.32)'; context.lineWidth = 1; context.beginPath(); context.moveTo(x, y); const rider = screenPoint(trip.rider); context.lineTo(rider[0], rider[1]); context.stroke(); }
    context.save(); context.translate(x, y); context.rotate(angle); context.fillStyle = '#ff3f9b'; context.strokeStyle = 'white'; context.lineWidth = 1.1;
    context.beginPath(); context.roundRect(-6, -3.4, 12, 6.8, 2.4); context.fill(); context.stroke(); context.fillStyle = '#351638'; context.fillRect(-2.4, -2.1, 4.4, 4.2); context.fillStyle = '#f9e71c'; context.fillRect(4.7, -2.1, 1.3, 1.2); context.fillRect(4.7, 1, 1.3, 1.2); context.restore();
  };
  const drawMap = (elapsed = 0, visibleTrips = trips) => {
    context.clearRect(0, 0, width, height);
    if (hotspotCenters[selectedScenario]) {
      const [x, y] = screenPoint(hotspotCenters[selectedScenario]); const pulse = 22 + Math.sin(elapsed * 3) * 4;
      context.fillStyle = 'rgba(35,136,255,.10)'; context.strokeStyle = 'rgba(35,136,255,.65)'; context.lineWidth = 1.2;
      context.beginPath(); context.arc(x, y, pulse, 0, Math.PI * 2); context.fill(); context.stroke();
      context.fillStyle = 'rgba(18,13,41,.82)'; context.beginPath(); context.roundRect(x - 40, y - 37, 80, 17, 8); context.fill();
      context.fillStyle = 'white'; context.font = '600 8px Raleway, sans-serif'; context.textAlign = 'center'; context.fillText('CONCERT EGRESS', x, y - 26);
    }
    cancellationMarkers = cancellationMarkers.filter((marker) => elapsed - marker.createdAt < 2.2);
    cancellationMarkers.forEach((marker) => {
      const [x, y] = screenPoint(marker.coordinate); const age = elapsed - marker.createdAt; const progress = age / 2.2; const radius = 7 + progress * 20;
      context.save(); context.globalAlpha = 1 - progress; context.strokeStyle = '#ff5278'; context.lineWidth = 2;
      context.beginPath(); context.arc(x, y, radius, 0, Math.PI * 2); context.stroke();
      context.beginPath(); context.moveTo(x - 4, y - 4); context.lineTo(x + 4, y + 4); context.moveTo(x + 4, y - 4); context.lineTo(x - 4, y + 4); context.stroke(); context.restore();
    });
    visibleTrips.forEach((trip) => { if (!trip.pickedUp && trip.hasRider) drawRider(trip); if (trip.hasDriver) drawVehicle(trip, elapsed); });
    const seconds = Math.floor(elapsed);
    root.querySelector('[data-rides-clock]').textContent = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  };
  const updateServiceLoad = (time, loadFactor) => {
    if (!servicePanel || time - lastServiceSample < 250) return;
    const sampleSeconds = Math.max(0.001, (time - lastServiceSample) / 1000); lastServiceSample = time; let total = 0;
    const sampledEvents = { ...pendingServiceEvents }; pendingServiceEvents.cancels = 0; pendingServiceEvents.resources = 0;
    servicePanel.querySelectorAll('[data-service-key]').forEach((row) => {
      const name = row.dataset.serviceKey; const profile = serviceProfiles[name];
      if (!profile) return;
      const jitter = 0.94 + Math.random() * 0.12; const overload = selectedScenario === 'overload' ? Math.max(0, (loadFactor - 0.42) / 0.58) : 0; const serviceOverload = overloadProfiles[name] || 0;
      const eventCount = sampledEvents[name] || 0; const rps = profile.eventDriven ? eventCount / sampleSeconds : Math.round(controls.load * profile.multiplier * loadFactor * jitter * (1 + overload * serviceOverload * 0.16)); total += rps;
      const pressure = name === 'resources' ? 0 : Math.max(0, loadFactor * controls.load / 100 - 0.82); const sampledLatency = rps === 0 ? 0 : Math.round(profile.latency * (1 + pressure * pressure * 4.5 + overload * serviceOverload) * jitter);
      const running = serviceRunningStats[name];
      if (profile.eventDriven) { running.elapsed += sampleSeconds; running.events += eventCount; if (eventCount > 0) { running.latencyTotal += sampledLatency; running.latencySamples += 1; } }
      const displayedRps = profile.eventDriven ? running.events / Math.max(running.elapsed, sampleSeconds) : rps;
      const displayedLatency = profile.eventDriven ? running.latencyTotal / Math.max(1, running.latencySamples) : sampledLatency;
      const history = serviceHistories[name]; history.push(rps); history.shift();
      row.querySelector('[data-service-rps]').textContent = profile.eventDriven ? displayedRps.toFixed(1) : rps.toLocaleString(); row.querySelector('[data-service-latency]').textContent = displayedLatency ? `${Math.round(displayedLatency)}ms` : '—';
      const health = row.querySelector('[data-service-health]'); const latencyRatio = displayedLatency / profile.latency; const critical = name !== 'resources' && latencyRatio > 3.2; const degraded = name !== 'resources' && latencyRatio > 1.7;
      health.textContent = critical ? 'Critical' : degraded ? 'Degraded' : 'Nominal'; health.classList.toggle('is-degraded', degraded && !critical); health.classList.toggle('is-critical', critical);
      const chart = row.querySelector('canvas'); const bounds = chart.getBoundingClientRect(); const ratio = Math.min(devicePixelRatio || 1, 2);
      if (chart.width !== Math.round(bounds.width * ratio)) { chart.width = Math.round(bounds.width * ratio); chart.height = Math.round(bounds.height * ratio); }
      const chartContext = chart.getContext('2d'); chartContext.setTransform(ratio, 0, 0, ratio, 0, 0); chartContext.clearRect(0, 0, bounds.width, bounds.height);
      chartContext.fillStyle = `${profile.color}18`; chartContext.strokeStyle = profile.color; chartContext.lineWidth = 1.4; chartContext.beginPath();
      const ceiling = profile.eventDriven ? Math.max(1, ...history) : Math.max(1, controls.load * profile.multiplier); history.forEach((value, index) => { const x = index / (history.length - 1) * bounds.width; const y = bounds.height - Math.min(1, value / ceiling) * (bounds.height - 3) - 1.5; if (index === 0) chartContext.moveTo(x, y); else chartContext.lineTo(x, y); });
      chartContext.lineTo(bounds.width, bounds.height); chartContext.lineTo(0, bounds.height); chartContext.closePath(); chartContext.fill(); chartContext.beginPath(); history.forEach((value, index) => { const x = index / (history.length - 1) * bounds.width; const y = bounds.height - Math.min(1, value / ceiling) * (bounds.height - 3) - 1.5; if (index === 0) chartContext.moveTo(x, y); else chartContext.lineTo(x, y); }); chartContext.stroke();
    });
    servicePanel.querySelector('[data-service-total]').textContent = `${Math.round(total).toLocaleString()} RPS`;
  };
  const tick = (time) => {
    const elapsed = (time - startTime) / 1000;
    const phase = phases.find((item) => elapsed < item.end);
    if (!phase) { pendingServiceEvents.resources += previousVisibleTripCount * 2; previousVisibleTripCount = 0; isTestRunning = false; stopButton.disabled = true; root.querySelector('[data-rides-phase]').textContent = 'Complete'; root.querySelector('[data-rides-status]').classList.remove('is-running'); root.querySelector('[data-rides-run] span').textContent = 'Run again'; return; }
    const factor = phase.name === 'Ramp' ? Math.max(0.12, elapsed / 12) : phase.name === 'Recovery' ? Math.max(0.08, (42 - elapsed) / 12) : 1;
    const visibleTrips = trips.slice(0, Math.max(1, Math.round(trips.length * factor)));
    const visibleDelta = visibleTrips.length - previousVisibleTripCount; if (visibleDelta !== 0) pendingServiceEvents.resources += Math.abs(visibleDelta) * 2; previousVisibleTripCount = visibleTrips.length;
    const activeRiders = visibleTrips.filter((trip) => !trip.pickedUp && trip.hasRider).length; const activeDrivers = visibleTrips.filter((trip) => trip.hasDriver).length; const activeTrips = visibleTrips.filter((trip) => trip.pickedUp).length;
    drawMap(elapsed, visibleTrips);
    try { updateServiceLoad(time, factor); } catch (error) { console.warn('Service telemetry update failed', error); }
    root.querySelector('[data-rides-fleet]').textContent = activeDrivers;
    root.querySelector('[data-rides-phase]').textContent = phase.name;
    root.querySelector('[data-rides-metric="requests"]').textContent = Math.round((activeRiders + activeTrips) * 84 * factor);
    root.querySelector('[data-rides-metric="trips"]').textContent = activeTrips;
    root.querySelector('[data-rides-metric="latency"]').textContent = `${(1.1 + Math.max(0, activeRiders - activeDrivers) * 0.7).toFixed(1)}s`;
    root.querySelector('[data-rides-metric="success"]').textContent = `${Math.max(82, Math.round(100 - controls.cancel - Math.max(0, activeRiders - activeDrivers) * 2))}%`;
    root.querySelector('[data-rides-metric="cancellations"]').textContent = cancelledRides.toLocaleString();
    root.querySelector('[data-rides-cancel-rate]').textContent = `${(cancelledRides / Math.max(1, cancelledRides + completedRides) * 100).toFixed(1)}% of outcomes`;
    animation = requestAnimationFrame(tick);
  };
  root.querySelectorAll('[data-rides-control]').forEach((control) => control.addEventListener('input', () => { controls[control.dataset.ridesControl] = Number(control.value); root.querySelector(`[data-rides-output="${control.dataset.ridesControl}"]`).textContent = `${control.value}%`; }));
  root.querySelectorAll('[data-rides-preset]').forEach((button) => button.addEventListener('click', () => {
    const values = { steady: [45, 80, 4], concert: [85, 62, 12], overload: [100, 75, 28] }[button.dataset.ridesPreset];
    selectedScenario = button.dataset.ridesPreset;
    servicePanel?.classList.toggle('is-overload', selectedScenario === 'overload');
    root.querySelectorAll('[data-rides-preset]').forEach((option) => { const selected = option === button; option.classList.toggle('is-active', selected); option.setAttribute('aria-pressed', selected.toString()); });
    ['load', 'supply', 'cancel'].forEach((name, index) => { controls[name] = values[index]; const input = root.querySelector(`[data-rides-control="${name}"]`); input.value = values[index]; root.querySelector(`[data-rides-output="${name}"]`).textContent = `${values[index]}%`; });
  }));
  stopButton.addEventListener('click', () => {
    if (!isTestRunning) return;
    cancelAnimationFrame(animation); isTestRunning = false; pendingServiceEvents.resources += previousVisibleTripCount * 2; previousVisibleTripCount = 0; cancellationMarkers = [];
    updateServiceLoad(Math.max(performance.now(), lastServiceSample + 251), 0); drawMap((performance.now() - startTime) / 1000, []);
    root.querySelector('[data-rides-fleet]').textContent = '0'; root.querySelector('[data-rides-metric="requests"]').textContent = '0'; root.querySelector('[data-rides-metric="trips"]').textContent = '0';
    root.querySelector('[data-rides-phase]').textContent = 'Stopped'; root.querySelector('[data-rides-status]').classList.remove('is-running'); root.querySelector('[data-rides-run] span').textContent = 'Run again'; stopButton.disabled = true;
  });
  root.querySelector('[data-rides-run]').addEventListener('click', async () => { cancelAnimationFrame(animation); isTestRunning = false; stopButton.disabled = true; const label = root.querySelector('[data-rides-run] span'); label.textContent = 'Routing fleet…'; root.querySelector('[data-rides-phase]').textContent = 'Routing'; const scenario = selectedScenario; try { const routes = await loadRoutes(); completedRides = 0; cancelledRides = 0; previousVisibleTripCount = 0; cancellationMarkers = []; pendingServiceEvents.cancels = 0; pendingServiceEvents.resources = 0; lastServiceSample = performance.now(); Object.values(serviceHistories).forEach((history) => history.fill(0)); Object.values(serviceRunningStats).forEach((stats) => { stats.events = 0; stats.elapsed = 0; stats.latencyTotal = 0; stats.latencySamples = 0; }); configureTrips(routes, 1); startTime = performance.now(); isTestRunning = true; stopButton.disabled = false; root.querySelector('[data-rides-status]').classList.add('is-running'); label.textContent = 'Restart test'; animation = requestAnimationFrame(tick); } catch (_error) { routeCaches[scenario] = null; root.querySelector('[data-rides-phase]').textContent = 'Route unavailable'; label.textContent = 'Try routing again'; } });
  window.addEventListener('resize', resize); resize(); drawMap();
};

const parsePhotoManifest = (root) => { try { return JSON.parse(root.dataset.photos || '[]'); } catch (_error) { return []; } };
const curatedCompositionProfiles = {
  '49823768202': { techniques: ['leading', 'thirds'], focus: { x: 66, y: 34 }, leadingPath: 'M0 31C24 35 45 38 66 34M0 63C27 57 48 45 66 34M18 100C34 69 49 46 66 34' },
  '49822918658': { techniques: ['pattern', 'density'], focus: { x: 52, y: 48 } },
  '53092827953': { techniques: ['space'], focus: { x: 50, y: 64 } },
};
const photoHash = (value) => [...value].reduce((hash, character) => ((hash * 33) ^ character.charCodeAt(0)) >>> 0, 5381);
const fallbackPhotoFeatures = (photo) => { const hash = photoHash(photo.url || 'photo'); return { red: 55 + hash % 180, green: 55 + (hash >> 8) % 180, blue: 55 + (hash >> 16) % 180, luminance: 25 + hash % 65, contrast: 25 + (hash >> 7) % 70, saliencyX: 25 + hash % 50, saliencyY: 25 + (hash >> 9) % 50, aspect: Number(photo.width || 1) / Number(photo.height || 1), analysisAvailable: false, compositionScores: {}, compositionPoints: [] }; };
const analyzePhoto = (photo) => new Promise((resolve) => {
  const fallback = fallbackPhotoFeatures(photo); const image = new Image(); image.crossOrigin = 'anonymous';
  image.onerror = () => resolve(fallback);
  image.onload = () => {
    try {
      const canvas = document.createElement('canvas'); canvas.width = 32; canvas.height = 32; const context = canvas.getContext('2d', { willReadFrequently: true }); context.drawImage(image, 0, 0, 32, 32); const pixels = context.getImageData(0, 0, 32, 32).data;
      let red = 0; let green = 0; let blue = 0; let luminance = 0; let contrast = 0; let weight = 0; let weightedX = 0; let weightedY = 0; let radialAlignment = 0; const lights = new Float32Array(1024); const zones = new Float32Array(9); const edgePoints = [];
      for (let y = 0; y < 32; y += 1) for (let x = 0; x < 32; x += 1) { const index = (y * 32 + x) * 4; const r = pixels[index]; const g = pixels[index + 1]; const b = pixels[index + 2]; const light = r * .2126 + g * .7152 + b * .0722; lights[y * 32 + x] = light; red += r; green += g; blue += b; luminance += light; }
      for (let y = 1; y < 32; y += 1) for (let x = 1; x < 32; x += 1) { const light = lights[y * 32 + x]; const gx = light - lights[y * 32 + x - 1]; const gy = light - lights[(y - 1) * 32 + x]; const edge = Math.hypot(gx, gy); if (edge < 8) continue; contrast += edge; weight += edge; weightedX += x * edge; weightedY += y * edge; zones[Math.min(2, Math.floor(y / 11)) * 3 + Math.min(2, Math.floor(x / 11))] += edge; edgePoints.push({ x, y, gx, gy, edge }); const rx = x - 15.5; const ry = y - 15.5; const radius = Math.hypot(rx, ry); if (radius && edge > 18) radialAlignment += Math.abs(gx * rx + gy * ry) / (edge * radius) * edge; }
      const saliencyX = weight ? weightedX / weight / 31 * 100 : 50; const saliencyY = weight ? weightedY / weight / 31 * 100 : 50; const focusX = saliencyX / 100 * 31; const focusY = saliencyY / 100 * 31; const thirdsDistance = Math.min(...[33.3, 66.6].flatMap((x) => [33.3, 66.6].map((y) => Math.hypot(saliencyX - x, saliencyY - y)))); const rows = [zones[0] + zones[1] + zones[2], zones[3] + zones[4] + zones[5], zones[6] + zones[7] + zones[8]]; const columns = [zones[0] + zones[3] + zones[6], zones[1] + zones[4] + zones[7], zones[2] + zones[5] + zones[8]]; const rowMaximum = Math.max(...rows, 1); const sideDifference = Math.abs(columns[0] - columns[2]) / Math.max(columns[0] + columns[2], 1); const salientCells = new Float32Array(36); edgePoints.forEach((point) => { const column = Math.min(5, Math.floor(point.x / (32 / 6))); const row = Math.min(5, Math.floor(point.y / (32 / 6))); salientCells[row * 6 + column] += point.edge; }); const cellCandidates = [...salientCells].map((value, index) => ({ value, column: index % 6, row: Math.floor(index / 6), x: (index % 6 + .5) / 6 * 100, y: (Math.floor(index / 6) + .5) / 6 * 100 })).sort((left, right) => right.value - left.value); const cellThreshold = (cellCandidates[0]?.value || 0) * .44; const salientGroups = []; cellCandidates.forEach((candidate) => { if (candidate.value < cellThreshold || salientGroups.length >= 8) return; if (salientGroups.every((group) => Math.hypot(group.column - candidate.column, group.row - candidate.row) >= 1.5)) salientGroups.push(candidate); }); let convergingWeight = 0; const convergenceBands = new Set(); const convergenceDirections = new Set();
      edgePoints.forEach((point) => { if (point.edge < 20) return; const tangentX = -point.gy / point.edge; const tangentY = point.gx / point.edge; if (Math.abs(tangentY) < .22) return; const dx = focusX - point.x; const dy = focusY - point.y; const distanceToLine = Math.abs(dx * tangentY - dy * tangentX); const distanceToFocus = Math.hypot(dx, dy); if (distanceToLine < 2.2 && distanceToFocus > 5) { convergingWeight += point.edge; convergenceBands.add(Math.min(3, Math.floor(distanceToFocus / 6))); const angle = (Math.atan2(tangentY, tangentX) + Math.PI) % Math.PI; convergenceDirections.add(Math.floor(angle / Math.PI * 6)); } });
      const correlation = (shiftX, shiftY) => { let product = 0; let leftSquare = 0; let rightSquare = 0; const mean = luminance / 1024; for (let y = 0; y < 32 - shiftY; y += 1) for (let x = 0; x < 32 - shiftX; x += 1) { const left = lights[y * 32 + x] - mean; const right = lights[(y + shiftY) * 32 + x + shiftX] - mean; product += left * right; leftSquare += left * left; rightSquare += right * right; } return product / Math.max(1, Math.sqrt(leftSquare * rightSquare)); }; let repeatedCorrelation = 0; for (let shift = 3; shift <= 12; shift += 1) repeatedCorrelation = Math.max(repeatedCorrelation, correlation(shift, 0), correlation(0, shift));
      const edgeCoverage = edgePoints.filter((point) => point.edge > 18).length / (31 * 31); const leadingEvidence = convergenceBands.size >= 2 && convergenceDirections.size >= 2 ? convergingWeight / Math.max(weight, 1) : 0; const sparseSpace = Math.max(0, 1 - edgeCoverage / .3); const zoneBalance = Math.min(...zones) / Math.max(...zones, 1); const groupWeight = salientGroups.reduce((sum, group) => sum + group.value, 0); const firstThree = salientGroups.slice(0, 3); const triangleArea = firstThree.length === 3 ? Math.abs(firstThree[0].x * (firstThree[1].y - firstThree[2].y) + firstThree[1].x * (firstThree[2].y - firstThree[0].y) + firstThree[2].x * (firstThree[0].y - firstThree[1].y)) / 2 / 10000 : 0; const triangleDominance = firstThree.reduce((sum, group) => sum + group.value, 0) / Math.max(groupWeight, 1); const triangleEvidence = Math.min(1, triangleArea / .12) * Math.max(0, (triangleDominance - .58) / .3); const oddCount = salientGroups.length === 3 || salientGroups.length === 5; const oddSimilarity = oddCount ? salientGroups[salientGroups.length - 1].value / Math.max(salientGroups[0].value, 1) : 0; const oddsEvidence = oddCount ? oddSimilarity * Math.min(1, groupWeight / Math.max(weight * .38, 1)) : 0; const layerSeparation = 1 - Math.min(...rows) / rowMaximum; const repetitionEvidence = Math.max(0, (repeatedCorrelation - .35) / .5) * Math.min(1, edgeCoverage / .2); const densityEvidence = Math.min(1, edgeCoverage / .28) * .72 + zoneBalance * .28; const compositionScores = { thirds: Math.max(0, 1 - thirdsDistance / 30), leading: Math.min(1, leadingEvidence * 5), triangle: Math.min(1, triangleEvidence), odds: Math.min(1, oddsEvidence), layers: Math.min(1, layerSeparation), space: Math.min(1, sparseSpace * .75 + sideDifference * .45), spiral: Math.min(1, radialAlignment / Math.max(weight, 1) * .7), pattern: Math.min(1, repetitionEvidence), density: Math.min(1, densityEvidence) };
      resolve({ red: red / 1024, green: green / 1024, blue: blue / 1024, luminance: luminance / 1024 / 2.55, contrast: Math.min(100, contrast / 1024), saliencyX, saliencyY, aspect: image.width / image.height, analysisAvailable: true, compositionScores, compositionPoints: salientGroups.map(({ x, y }) => ({ x, y })) });
    } catch (_error) { resolve(fallback); }
  };
  image.src = photo.url;
});

const setupPhotoConstellation = () => {
  const root = document.querySelector('[data-photo-constellation]'); if (!root) return; const photos = parsePhotoManifest(root); if (!photos.length) return;
  const canvas = root.querySelector('[data-constellation-canvas]'); const context = canvas.getContext('2d'); const preview = root.querySelector('[data-constellation-preview]');
  let width; let height; let axis = 'similarity'; let scale = 1; let offsetX = 0; let offsetY = 0; let dragging = false; let previousPointer; let startPointer; let nodes = photos.map((photo) => ({ photo, features: fallbackPhotoFeatures(photo), image: null, x: 0, y: 0 }));
  const positionNodes = () => nodes.forEach((node, index) => { const f = node.features; if (axis === 'color') { node.x = (f.red - f.blue + 255) / 510; node.y = f.green / 255; } else if (axis === 'light') { node.x = f.luminance / 100; node.y = f.contrast / 100; } else if (axis === 'shape') { node.x = Math.min(1, f.aspect / 2); node.y = (index % 7) / 7; } else { node.x = (f.red * .45 + f.green * .15 + f.aspect * 70) % 255 / 255; node.y = (f.blue * .4 + f.luminance * 1.5 + f.contrast) % 180 / 180; } });
  const resize = () => { const bounds = canvas.getBoundingClientRect(); const ratio = Math.min(devicePixelRatio || 1, 2); width = bounds.width; height = bounds.height; canvas.width = width * ratio; canvas.height = height * ratio; context.setTransform(ratio, 0, 0, ratio, 0, 0); draw(); };
  const screen = (node) => [((node.x - .5) * width * .82 + width / 2 + offsetX) * scale - width * (scale - 1) / 2, ((node.y - .5) * height * .78 + height / 2 + offsetY) * scale - height * (scale - 1) / 2];
  const draw = () => { context.fillStyle = '#100b25'; context.fillRect(0, 0, width, height); context.strokeStyle = 'rgba(153,140,207,.12)'; nodes.forEach((node, index) => { const [x, y] = screen(node); const neighbor = nodes[(index + 1) % nodes.length]; const [nx, ny] = screen(neighbor); context.beginPath(); context.moveTo(x, y); context.lineTo(nx, ny); context.stroke(); }); nodes.forEach((node) => { const [x, y] = screen(node); context.save(); context.beginPath(); context.arc(x, y, 13, 0, Math.PI * 2); context.clip(); if (node.image?.complete) context.drawImage(node.image, x - 18, y - 14, 36, 28); else { const f = node.features; context.fillStyle = `rgb(${f.red} ${f.green} ${f.blue})`; context.fillRect(x - 14, y - 14, 28, 28); } context.restore(); context.strokeStyle = 'rgba(255,255,255,.72)'; context.beginPath(); context.arc(x, y, 13, 0, Math.PI * 2); context.stroke(); }); };
  const selectAt = (clientX, clientY) => { const bounds = canvas.getBoundingClientRect(); const point = [clientX - bounds.left, clientY - bounds.top]; const nearest = nodes.map((node) => ({ node, distance: Math.hypot(screen(node)[0] - point[0], screen(node)[1] - point[1]) })).sort((a, b) => a.distance - b.distance)[0]; if (!nearest || nearest.distance > 30) return; const photo = nearest.node.photo; preview.classList.add('is-visible'); preview.querySelector('img').src = photo.url; preview.querySelector('strong').textContent = photo.title || 'Untitled frame'; preview.querySelector('p').textContent = photo.description || 'A neighboring moment in the archive.'; };
  Promise.all(nodes.map(async (node) => { node.features = await analyzePhoto(node.photo); const image = new Image(); image.onload = draw; image.src = node.photo.url; node.image = image; })).then(() => { positionNodes(); root.querySelector('[data-constellation-status]').textContent = `${nodes.length} frames mapped`; draw(); });
  root.querySelectorAll('[data-constellation-axis]').forEach((button) => button.addEventListener('click', () => { axis = button.dataset.constellationAxis; root.querySelectorAll('[data-constellation-axis]').forEach((item) => item.classList.toggle('is-active', item === button)); positionNodes(); draw(); }));
  canvas.addEventListener('pointerdown', (event) => { dragging = true; startPointer = [event.clientX, event.clientY]; previousPointer = startPointer; canvas.setPointerCapture(event.pointerId); }); canvas.addEventListener('pointermove', (event) => { if (!dragging) return; offsetX += (event.clientX - previousPointer[0]) / scale; offsetY += (event.clientY - previousPointer[1]) / scale; previousPointer = [event.clientX, event.clientY]; draw(); }); canvas.addEventListener('pointerup', (event) => { if (Math.hypot(event.clientX - startPointer[0], event.clientY - startPointer[1]) < 4) selectAt(event.clientX, event.clientY); dragging = false; }); canvas.addEventListener('wheel', (event) => { event.preventDefault(); scale = Math.max(.7, Math.min(2.6, scale + (event.deltaY < 0 ? .12 : -.12))); draw(); }, { passive: false }); window.addEventListener('resize', resize); positionNodes(); resize();
};

const setupPhotographersEye = () => {
  const root = document.querySelector('[data-photographers-eye]'); if (!root) return; const photos = parsePhotoManifest(root); if (!photos.length) return; const image = root.querySelector('[data-eye-image]'); let selected = 0; let mode = 'attention';
  const render = async () => { const photo = photos[selected]; image.src = photo.url; root.querySelector('[data-eye-status]').textContent = 'Analyzing frame…'; const features = await analyzePhoto(photo); root.querySelectorAll('[data-eye-saliency] circle').forEach((circle) => { circle.setAttribute('cx', features.saliencyX); circle.setAttribute('cy', features.saliencyY); }); root.dataset.eyeMode = mode; root.querySelector('[data-eye-luminance]').textContent = `${Math.round(features.luminance)}%`; root.querySelector('[data-eye-contrast]').textContent = `${Math.round(features.contrast)}%`; root.querySelector('[data-eye-orientation]').textContent = features.aspect > 1.15 ? 'Landscape' : features.aspect < .85 ? 'Portrait' : 'Square'; root.querySelector('[data-eye-reading]').textContent = features.contrast > 55 ? 'High-energy visual structure' : features.luminance < 38 ? 'Low-key visual hierarchy' : 'Balanced visual hierarchy'; root.querySelector('[data-eye-copy]').textContent = `The strongest local contrast converges near ${Math.round(features.saliencyX)}% × ${Math.round(features.saliencyY)}% of the frame.`; root.querySelector('[data-eye-status]').textContent = 'Analysis complete'; };
  root.querySelectorAll('[data-eye-select]').forEach((button) => button.addEventListener('click', () => { selected = Number(button.dataset.eyeSelect); root.querySelectorAll('[data-eye-select]').forEach((item) => item.classList.toggle('is-active', item === button)); render(); })); root.querySelectorAll('[data-eye-mode]').forEach((button) => button.addEventListener('click', () => { mode = button.dataset.eyeMode; root.querySelectorAll('[data-eye-mode]').forEach((item) => item.classList.toggle('is-active', item === button)); root.dataset.eyeMode = mode; })); render();
};

const setupPhotoTimeline = () => {
  const root = document.querySelector('[data-photo-timeline]'); if (!root) return; const photos = parsePhotoManifest(root).sort((a, b) => Number(a.timestamp || 0) - Number(b.timestamp || 0)); if (!photos.length) return; const track = root.querySelector('[data-timeline-track]'); const scrubber = root.querySelector('[data-timeline-scrubber]'); let selected = 0;
  photos.forEach((photo, index) => { const figure = document.createElement('button'); figure.type = 'button'; figure.dataset.timelineIndex = index; figure.innerHTML = `<span>${String(index + 1).padStart(2, '0')}</span><img src="${photo.url}" alt="${photo.title || ''}" loading="lazy">`; figure.addEventListener('click', () => update(index)); track.appendChild(figure); });
  const update = (index) => { selected = Math.max(0, Math.min(photos.length - 1, index)); scrubber.value = selected; track.style.transform = `translateX(${-selected * 13.5 - 6}rem)`; track.querySelectorAll('button').forEach((item, itemIndex) => item.classList.toggle('is-active', itemIndex === selected)); const photo = photos[selected]; const date = photo.timestamp ? new Date(Number(photo.timestamp) * 1000) : null; root.querySelector('[data-timeline-year]').textContent = date && !Number.isNaN(date.valueOf()) ? date.getFullYear() : 'Archive'; root.querySelector('[data-timeline-title]').textContent = photo.title || photo.description || 'Untitled frame'; root.querySelector('[data-timeline-position]').textContent = `${String(selected + 1).padStart(2, '0')} / ${String(photos.length).padStart(2, '0')}`; };
  scrubber.addEventListener('input', () => update(Number(scrubber.value))); root.querySelector('[data-timeline-action="previous"]').addEventListener('click', () => update(selected - 1)); root.querySelector('[data-timeline-action="next"]').addEventListener('click', () => update(selected + 1)); root.querySelector('.time-machine-viewport').addEventListener('wheel', (event) => { event.preventDefault(); update(selected + (event.deltaY > 0 || event.deltaX > 0 ? 1 : -1)); }, { passive: false }); update(0);
};

const allowCompositionMouseSwipe = true;

const setupCompositionStudio = () => {
  const root = document.querySelector('[data-composition-studio]'); if (!root) return; const photos = parsePhotoManifest(root); if (!photos.length) return;
  const image = root.querySelector('[data-composition-image]');
  const stage = root.querySelector('[data-composition-stage]'); const track = root.querySelector('[data-composition-track]'); const filmstrip = root.querySelector('.composition-filmstrip > div');
  const peeks = { [-1]: root.querySelector('[data-composition-peek="previous"]'), 1: root.querySelector('[data-composition-peek="next"]') };
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const overlay = root.querySelector('.composition-overlay');
  // Keep one frame. Contain shows the whole photo, and the overlay is pinned to that visible rectangle.
  const fitOverlay = () => {
    const stageWidth = stage.clientWidth; const stageHeight = stage.clientHeight;
    const aspect = image.naturalWidth / image.naturalHeight;
    if (!(stageWidth > 0 && stageHeight > 0 && aspect > 0)) return;
    let width = stageWidth; let height = stageWidth / aspect;
    if (height > stageHeight) { height = stageHeight; width = stageHeight * aspect; }
    overlay.style.left = `${(stageWidth - width) / 2}px`;
    overlay.style.top = `${(stageHeight - height) / 2}px`;
    overlay.style.width = `${width}px`;
    overlay.style.height = `${height}px`;
    overlay.style.right = 'auto';
    overlay.style.bottom = 'auto';
  };
  let selected = 0; let technique = 'thirds'; let features = fallbackPhotoFeatures(photos[0]); let renderVersion = 0;
  const hideCompositionOverlay = () => {
    root.classList.add('is-reading-pending');
    root.querySelectorAll('[data-overlay]').forEach((item) => item.classList.remove('is-active'));
  };
  const beginPhotoChange = () => {
    // Drop any in-flight reading for the photo we are leaving so it cannot paint onto the next frame.
    renderVersion += 1;
    hideCompositionOverlay();
  };
  const techniqueCopy = () => ({
    thirds: ['Balance across the frame', `The strongest measurable detail sits near ${Math.round(features.saliencyX)}% × ${Math.round(features.saliencyY)}%. The thirds grid reveals whether that visual weight is centered, counterbalanced, or deliberately held toward an edge.`],
    leading: features.curated ? ['Architecture guides the eye', 'The curved walkways enter from multiple edges and carry attention toward the human figure. Their repeated arcs create depth while keeping the subject visually anchored.'] : ['Lines create direction', 'Street edges, shadows, architecture, and gestures can pull attention toward a subject. These candidate diagonals demonstrate visual flow—not a claim that every detected edge was intentional.'],
    triangle: ['Three points create an implied path', 'Three dominant, non-collinear areas form an implied triangle. The eye travels between its corners, creating structure and tension without requiring visible connecting lines.'],
    odds: ['An odd grouping resists symmetry', `The analysis found ${features.compositionPoints?.length || 'an odd number of'} distinct visual groups. Groups of three or five often feel balanced without becoming rigidly paired or symmetrical.`],
    layers: ['Depth carries the story', 'Foreground, middle ground, and background let several moments coexist. Overlap and scale turn a flat photograph into a scene the eye can travel through.'],
    space: ['Silence around the subject', `Large areas with little edge activity create negative space around the visual anchor. That restraint can suggest scale, isolation, stillness, or room for a subject to move into.`],
    spiral: ['A slower path through the frame', 'Curves and repeating visual weight can circulate attention rather than sending it directly to one point. The spiral is an interpretive comparison, not a formula for quality.'],
    pattern: ['Repetition creates rhythm', 'Similar structures recur across the frame, establishing a visual beat. Changes in color and detail interrupt that repetition just enough to keep the pattern active.'],
    density: ['The pattern fills the frame', 'Edge activity is distributed across nearly the entire image, leaving very little negative space. The composition emphasizes abundance, scale, and surface rather than isolating one subject.'],
    frame: ['A scene within the scene', 'A visible architectural or foreground boundary encloses the subject, concentrating attention while adding context and depth.'],
    symmetry: ['Order around an axis', 'Mirrored or centrally balanced forms give the scene visual stability; small departures from that order can become especially noticeable.'],
    juxtaposition: ['Two elements create a third idea', 'The relationship between two subjects or objects creates meaning through contrast, resemblance, scale, gesture, or coincidence.'],
    color: ['Color organizes attention', 'A specific repeated, complementary, or isolated color relationship carries visual weight and connects otherwise separate parts of the frame.'],
    diagonal: ['A diagonal energizes the frame', 'A strong slanted edge divides the image or creates tension and movement without necessarily directing attention toward one subject.'],
    perspective: ['Perspective constructs depth', 'Converging edges, foreshortening, viewpoint, or relative size make the eye travel into the scene and establish a strong sense of spatial depth.'],
    abstraction: ['Form overtakes subject', 'Cropping, geometry, texture, shadow, or an unusual viewpoint makes the arrangement of forms more immediate than literal subject recognition.'],
    motion_blur: ['Blur carries movement', 'Directional subject or camera blur turns elapsed movement into a visible path and gives the still frame a sense of velocity.'],
    light: ['Light establishes the subject', 'A specific pool, shaft, edge, or pattern of light and shadow organizes attention rather than merely providing exposure.'],
    silhouette: ['Outline becomes the subject', 'A dark figure or object separates cleanly from a brighter field, making shape and gesture the photograph’s primary visual language.'],
    reflection: ['A reflection doubles the scene', 'A reflected form creates visual dialogue, ambiguity, symmetry, or layering with its source in the physical scene.'],
    scale: ['Size establishes hierarchy', 'A strong size relationship between identifiable subjects communicates distance, environmental scale, vulnerability, humor, or visual dominance.'],
    occlusion: ['Concealment creates a reveal', 'Overlap or partial concealment makes the eye reconstruct the subject, creating depth, ambiguity, suspense, or a layered visual discovery.'],
    balance: ['Unequal weight finds equilibrium', 'Different visual masses counterweight one another across the frame without depending on symmetry or equal spacing.'],
    low_high_angle: ['Viewpoint reshapes the scene', 'An unusually low or elevated camera position changes apparent scale, geometry, and the subject’s relationship to the surrounding environment.'],
  })[technique];
  const modelTechnique = () => features.modelTechniques?.find((item) => item.key === technique);
  const activeTechniqueCopy = () => { const reading = modelTechnique(); return reading ? [reading.title, reading.explanation] : techniqueCopy(); };
  const pointPath = (techniquePoints, close = false) => techniquePoints.length > 1 ? `M${techniquePoints.map((point) => `${point.x} ${point.y}`).join('L')}${close ? 'Z' : ''}` : '';
  const applyModelGeometry = () => {
    const reading = modelTechnique(); if (!reading) return;
    const techniquePoints = reading.points || []; const region = reading.region;
    if (technique === 'leading' && techniquePoints.length > 1) root.querySelector('[data-overlay="leading"] path').setAttribute('d', pointPath(techniquePoints));
    if (technique === 'diagonal' && techniquePoints.length > 1) root.querySelector('[data-composition-diagonal]').setAttribute('d', pointPath(techniquePoints));
    if (technique === 'spiral' && techniquePoints.length > 1) root.querySelector('[data-overlay="spiral"] path').setAttribute('d', pointPath(techniquePoints));
    if (technique === 'pattern' && techniquePoints.length > 1) root.querySelector('[data-overlay="pattern"] path').setAttribute('d', pointPath(techniquePoints));
    if (technique === 'layers' && techniquePoints.length > 1) root.querySelector('[data-overlay="layers"] path').setAttribute('d', pointPath(techniquePoints));
    if (technique === 'triangle' && techniquePoints.length === 3) root.querySelector('[data-composition-triangle]').setAttribute('d', pointPath(techniquePoints, true));
    if (technique === 'odds') root.querySelectorAll('[data-overlay="odds"] circle').forEach((circle, index) => { const point = techniquePoints[index]; circle.hidden = !point; if (point) { circle.setAttribute('cx', point.x); circle.setAttribute('cy', point.y); } });
    if (['space', 'density', 'frame', 'color'].includes(technique) && region) { const rect = root.querySelector(`[data-overlay="${technique}"] rect`); ['x', 'y', 'width', 'height'].forEach((attribute) => rect.setAttribute(attribute, region[attribute])); }
    if (technique === 'symmetry' && techniquePoints.length === 2) root.querySelector('[data-composition-symmetry]').setAttribute('d', pointPath(techniquePoints));
    if (technique === 'juxtaposition') { const group = root.querySelector('[data-overlay="juxtaposition"]'); group.querySelectorAll('circle').forEach((circle, index) => { const point = techniquePoints[index]; circle.hidden = !point; if (point) { circle.setAttribute('cx', point.x); circle.setAttribute('cy', point.y); } }); if (techniquePoints.length === 2) group.querySelector('path').setAttribute('d', pointPath(techniquePoints)); }
    if (technique === 'color') root.querySelectorAll('[data-overlay="color"] circle').forEach((circle, index) => { const point = techniquePoints[index]; circle.hidden = !point; if (point) { circle.setAttribute('cx', point.x); circle.setAttribute('cy', point.y); } });
    if (['perspective', 'motion_blur', 'low_high_angle'].includes(technique) && techniquePoints.length > 1) root.querySelector(`[data-overlay="${technique}"] path`).setAttribute('d', pointPath(techniquePoints));
    if (['abstraction', 'light', 'silhouette', 'occlusion'].includes(technique) && region) { const rect = root.querySelector(`[data-overlay="${technique}"] rect`); ['x', 'y', 'width', 'height'].forEach((attribute) => rect.setAttribute(attribute, region[attribute])); }
    if (['reflection', 'scale', 'balance'].includes(technique)) { const group = root.querySelector(`[data-overlay="${technique}"]`); group.querySelectorAll('circle').forEach((circle, index) => { const point = techniquePoints[index]; circle.hidden = !point; if (point) { circle.setAttribute('cx', point.x); circle.setAttribute('cy', point.y); } }); if (techniquePoints.length > 1) group.querySelector('path').setAttribute('d', pointPath(techniquePoints)); }
    const focus = techniquePoints[techniquePoints.length - 1] || (region ? { x: region.x + region.width / 2, y: region.y + region.height / 2 } : null);
    if (focus) { features.saliencyX = focus.x; features.saliencyY = focus.y; root.style.setProperty('--composition-focus-x', `${focus.x}%`); root.style.setProperty('--composition-focus-y', `${focus.y}%`); root.querySelector('[data-composition-focus]').setAttribute('cx', focus.x); root.querySelector('[data-composition-focus]').setAttribute('cy', focus.y); }
  };
  const applyTechnique = () => {
    applyModelGeometry();
    const overlayCanvas = root.querySelector('.composition-overlay'); root.querySelectorAll('[data-overlay]').forEach((overlay) => overlay.classList.toggle('is-active', overlay.dataset.overlay === technique)); overlayCanvas.classList.remove('is-animating'); void overlayCanvas.getBoundingClientRect(); overlayCanvas.classList.add('is-animating'); root.querySelectorAll('[data-technique]').forEach((button) => { const active = button.dataset.technique === technique; button.classList.toggle('is-active', active); button.setAttribute('aria-selected', active.toString()); });
    const [title, copy] = activeTechniqueCopy(); root.querySelector('[data-composition-title]').textContent = title; root.querySelector('[data-composition-copy]').textContent = copy; root.querySelector('[data-composition-stage-label]').textContent = technique.replace(/[_-]/g, ' ');
  };
  const selectRelevantTechniques = () => {
    const ranked = Object.entries(features.compositionScores || {}).sort((left, right) => right[1] - left[1]); const relevant = ranked.filter(([, score], index) => index < 3 && score >= .55).map(([name]) => name);
    root.querySelectorAll('[data-technique]').forEach((button) => { const score = features.compositionScores?.[button.dataset.technique]; button.hidden = !relevant.includes(button.dataset.technique); button.title = Number.isFinite(score) ? `Relative evidence ${Math.round(score * 100)}%` : ''; });
    if (!features.analysisAvailable || !relevant.length) { root.querySelectorAll('[data-technique]').forEach((button) => { button.hidden = true; }); root.querySelectorAll('[data-overlay]').forEach((overlay) => overlay.classList.remove('is-active')); root.querySelector('[data-composition-title]').textContent = features.analysisAvailable ? 'No dominant textbook geometry' : 'Pixel analysis unavailable'; root.querySelector('[data-composition-copy]').textContent = features.modelSummary || (features.analysisAvailable ? 'This frame does not strongly match the limited structures this study can measure. Its interest may come from subject, timing, gesture, color, or meaning instead.' : 'This image host did not permit browser pixel access, so the studio will not invent compositional claims for this frame.'); root.querySelector('[data-composition-stage-label]').textContent = 'Original frame'; return false; }
    technique = relevant[0]; return true;
  };
  const renderPhoto = async () => {
    const version = ++renderVersion;
    const photo = photos[selected]; if (image.getAttribute('src') !== photo.url) image.src = photo.url; fitOverlay(); image.alt = photo.title || 'Selected street photograph'; root.querySelector('[data-composition-index]').textContent = String(selected + 1).padStart(2, '0'); root.querySelector('[data-composition-stage-label]').classList.add('is-pending'); root.querySelectorAll('[data-composition-select]').forEach((button) => button.classList.toggle('is-active', Number(button.dataset.compositionSelect) === selected));
    root.querySelectorAll('[data-overlay]').forEach((item) => item.classList.remove('is-active')); preparePeeks(); scrollFilmstripToSelection();
    const analyzedFeatures = await analyzePhoto(photo); if (version !== renderVersion) return; features = analyzedFeatures; const profile = curatedCompositionProfiles[String(photo.id)]; const modelAnalysis = photo.composition; const modelReadings = (modelAnalysis?.techniques || []).filter((item) => item.points?.length);
    if (modelAnalysis && Array.isArray(modelReadings)) { const firstPoint = modelReadings.flatMap((item) => item.points || [])[0]; features = { ...features, analysisAvailable: true, saliencyX: firstPoint?.x || features.saliencyX, saliencyY: firstPoint?.y || features.saliencyY, compositionScores: Object.fromEntries(modelReadings.map((item) => [item.key, item.confidence])), modelTechniques: modelReadings, modelSummary: modelAnalysis.summary, modelAnalyzed: true }; }
    else if (profile) { features = { ...features, analysisAvailable: true, saliencyX: profile.focus.x, saliencyY: profile.focus.y, compositionScores: Object.fromEntries(profile.techniques.map((name, index) => [name, 1 - index * .04])), curated: true }; }
    root.querySelector('[data-composition-source]').textContent = features.modelAnalyzed ? 'Vision analysis / Persisted reading' : profile ? 'Photographer annotation / Authored reading' : 'Image-specific reading / Browser analyzed'; root.style.setProperty('--composition-focus-x', `${features.saliencyX}%`); root.style.setProperty('--composition-focus-y', `${features.saliencyY}%`); root.querySelector('[data-composition-focus]').setAttribute('cx', features.saliencyX); root.querySelector('[data-composition-focus]').setAttribute('cy', features.saliencyY); const space = root.querySelector('[data-composition-space]'); space.setAttribute('x', features.saliencyX > 50 ? 0 : 65); const leadingPath = root.querySelector('[data-overlay="leading"] path'); leadingPath.setAttribute('d', profile?.leadingPath || `M0 92L${features.saliencyX} ${features.saliencyY}L100 58M8 100L${features.saliencyX} ${features.saliencyY}L86 0`); const trianglePoints = (features.compositionPoints || []).slice(0, 3); if (trianglePoints.length === 3) root.querySelector('[data-composition-triangle]').setAttribute('d', `M${trianglePoints[0].x} ${trianglePoints[0].y}L${trianglePoints[1].x} ${trianglePoints[1].y}L${trianglePoints[2].x} ${trianglePoints[2].y}Z`); root.querySelectorAll('[data-overlay="odds"] circle').forEach((circle, index) => { const point = features.compositionPoints?.[index]; circle.hidden = !point; if (point) { circle.setAttribute('cx', point.x); circle.setAttribute('cy', point.y); } }); if (selectRelevantTechniques()) applyTechnique(); root.querySelector('[data-composition-stage-label]').classList.remove('is-pending'); root.classList.remove('is-reading-pending');
  };
  const wrapIndex = (index) => (index + photos.length) % photos.length;
  const neighborIndex = (direction) => { const index = selected + direction; return index >= 0 && index < photos.length ? index : null; };
  function preparePeeks() { [-1, 1].forEach((direction) => { const index = neighborIndex(direction); peeks[direction].hidden = index === null; if (index !== null && peeks[direction].getAttribute('src') !== photos[index].url) peeks[direction].src = photos[index].url; }); }
  function scrollFilmstripToSelection() {
    const thumbnail = filmstrip?.querySelector(`[data-composition-select="${selected}"]`); if (!thumbnail) return;
    const stripBounds = filmstrip.getBoundingClientRect(); const thumbnailBounds = thumbnail.getBoundingClientRect();
    filmstrip.scrollTo({ left: filmstrip.scrollLeft + thumbnailBounds.left - stripBounds.left - (stripBounds.width - thumbnailBounds.width) / 2, behavior: reducedMotion.matches ? 'auto' : 'smooth' });
  }
  let trackAnimation = 0; let trackAnimationDone = null;
  const setTrackOffset = (offset) => { track.style.transition = 'none'; track.style.transform = `translateX(${!offset ? 0 : offset}${typeof offset === 'number' || !offset ? 'px' : ''})`; };
  const readTrackOffset = () => { const transform = getComputedStyle(track).transform; return !transform || transform === 'none' ? 0 : new DOMMatrixReadOnly(transform).m41; };
  const stopTrackAnimation = () => { if (trackAnimation) cancelAnimationFrame(trackAnimation); trackAnimation = 0; const done = trackAnimationDone; trackAnimationDone = null; if (done) done(); };
  const animateTrackTo = (target) => new Promise((resolve) => {
    stopTrackAnimation();
    const from = readTrackOffset();
    if (reducedMotion.matches || Math.abs(from - target) < 0.5) { setTrackOffset(target); resolve(); return; }
    const started = performance.now(); trackAnimationDone = resolve;
    const tick = (now) => {
      const progress = Math.min(1, (now - started) / 320); const eased = 1 - (1 - progress) ** 3;
      track.style.transform = `translateX(${from + (target - from) * eased}px)`;
      if (progress < 1) trackAnimation = requestAnimationFrame(tick);
      else { trackAnimation = 0; trackAnimationDone = null; setTrackOffset(target); resolve(); }
    };
    trackAnimation = requestAnimationFrame(tick);
  });
  const freezeTrack = () => { const offset = readTrackOffset(); stopTrackAnimation(); setTrackOffset(offset); return offset; };
  const waitForDecode = async (element) => {
    let timeout;
    try {
      await Promise.race([
        element.decode(),
        new Promise((resolve) => { timeout = window.setTimeout(resolve, 250); }),
      ]);
    } catch {
      // Let navigation finish even if the image fails to decode.
    } finally {
      window.clearTimeout(timeout);
    }
  };
  let sliding = false; let gesture; let motion = 0; let activeSlide = null;
  const showMainPhoto = (url) => { if (image.getAttribute('src') !== url) image.src = url; };
  const slideDistance = () => { const gap = getComputedStyle(stage).getPropertyValue('--composition-slide-gap').trim(); const gapPx = gap.endsWith('rem') ? parseFloat(gap) * parseFloat(getComputedStyle(document.documentElement).fontSize) : parseFloat(gap) || 16; return stage.clientWidth + gapPx; };
  const cancelSlide = () => { if (!sliding) return freezeTrack(); motion += 1; sliding = false; activeSlide = null; const offset = freezeTrack(); showMainPhoto(photos[selected].url); return offset; };
  const finishActiveSlide = () => { if (!activeSlide) return; const target = activeSlide.index; motion += 1; sliding = false; activeSlide = null; selected = target; showMainPhoto(photos[selected].url); stopTrackAnimation(); setTrackOffset(0); renderPhoto(); };
  const takeOverSlide = () => {
    if (!sliding || !activeSlide) return Math.abs(readTrackOffset()) > 0.5 ? freezeTrack() : 0;
    motion += 1; sliding = false;
    const offset = freezeTrack(); const direction = activeSlide.direction; const target = activeSlide.index; const distance = slideDistance();
    const progress = direction > 0 ? -offset / distance : offset / distance;
    activeSlide = null;
    if (progress >= 0.5) {
      showMainPhoto(photos[target].url);
      if (image.complete && image.naturalWidth) {
        selected = target; setTrackOffset(offset + direction * distance); renderPhoto();
        return readTrackOffset();
      }
      showMainPhoto(photos[selected].url);
    }
    return offset;
  };
  const slideTo = async (index, direction) => {
    if (index === selected && !sliding) return;
    if (sliding) cancelSlide();
    if (index === selected) { animateTrackTo(0).then(() => { if (!gesture?.dragging && !sliding) root.classList.remove('is-swiping'); }); return; }
    beginPhotoChange();
    if (reducedMotion.matches) { setTrackOffset(0); root.classList.remove('is-swiping'); selected = index; renderPhoto(); return; }
    const id = ++motion;
    sliding = true; activeSlide = { index, direction }; root.classList.add('is-swiping');
    try {
      const peek = peeks[direction]; if (peek.getAttribute('src') !== photos[index].url) peek.src = photos[index].url; peek.hidden = false;
      await waitForDecode(peek);
      if (id !== motion) return;
      await animateTrackTo(-direction * slideDistance());
      if (id !== motion) return;
      showMainPhoto(photos[index].url);
      await waitForDecode(image);
      if (id !== motion) return;
      selected = index;
      setTrackOffset(0);
      renderPhoto();
    } finally {
      if (id === motion) { activeSlide = null; setTrackOffset(0); sliding = false; root.classList.remove('is-swiping'); }
    }
  };
  const step = (direction) => { if (sliding) finishActiveSlide(); slideTo(wrapIndex(selected + direction), direction); };

  if (allowCompositionMouseSwipe) stage.classList.add('allows-mouse-swipe');
  const flickMaxIdle = 100;
  const endGesture = (event, commit = false) => {
    if (gesture?.id !== event.pointerId) return;
    const { dragging, offset, velocity, lastTime } = gesture;
    gesture = null;
    if (stage.hasPointerCapture(event.pointerId)) stage.releasePointerCapture(event.pointerId);
    if (!dragging) { if (!sliding && Math.abs(offset) > 0.5) { animateTrackTo(0).then(() => { if (!gesture?.dragging && !sliding) root.classList.remove('is-swiping'); }); } else if (!sliding) root.classList.remove('is-swiping'); return; }
    const direction = offset < 0 ? 1 : -1; const target = neighborIndex(direction);
    const flicked = event.timeStamp - lastTime <= flickMaxIdle
      && Math.abs(velocity) > .45 && Math.sign(velocity) === Math.sign(offset) && Math.abs(offset) > 24;
    if (commit && target !== null && (flicked || Math.abs(offset) > stage.clientWidth * .3)) { slideTo(target, direction); return; }
    animateTrackTo(0).then(() => { if (!gesture?.dragging && !sliding) { root.classList.remove('is-swiping'); void image.offsetWidth; } });
  };
  stage.addEventListener('dragstart', (event) => event.preventDefault());
  stage.addEventListener('pointerdown', (event) => {
    if (gesture || !event.isPrimary || photos.length < 2) return;
    if (event.pointerType === 'mouse' && (!allowCompositionMouseSwipe || event.button !== 0)) return;
    const offset = sliding ? takeOverSlide() : (Math.abs(readTrackOffset()) > 0.5 ? freezeTrack() : 0);
    stage.setPointerCapture(event.pointerId);
    gesture = { id: event.pointerId, startX: event.clientX, startY: event.clientY, lastX: event.clientX, lastTime: event.timeStamp, velocity: 0, offset, baseOffset: offset, dragging: Math.abs(offset) > 0.5 };
    if (gesture.dragging) {
      root.classList.add('is-swiping'); preparePeeks();
      [-1, 1].forEach((direction) => { peeks[direction].hidden = neighborIndex(direction) === null; });
    }
  });
  stage.addEventListener('pointermove', (event) => {
    if (gesture?.id !== event.pointerId) return;
    if (event.pointerType === 'mouse' && !(event.buttons & 1)) { endGesture(event); return; }
    const dx = event.clientX - gesture.startX; const dy = event.clientY - gesture.startY;
    if (!gesture.dragging) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { endGesture(event); return; }
      if (Math.abs(dx) < 10) return;
      gesture.dragging = true; root.classList.add('is-swiping'); preparePeeks();
      [-1, 1].forEach((direction) => { peeks[direction].hidden = neighborIndex(direction) === null; });
    }
    if (event.clientX !== gesture.lastX) {
      const elapsed = event.timeStamp - gesture.lastTime;
      if (elapsed > 0) gesture.velocity = (elapsed <= flickMaxIdle ? gesture.velocity * .2 : 0) + (event.clientX - gesture.lastX) / elapsed * .8;
      gesture.lastX = event.clientX; gesture.lastTime = event.timeStamp;
    }
    const raw = gesture.baseOffset + dx; const direction = raw < 0 ? 1 : -1; const atEdge = raw !== 0 && neighborIndex(direction) === null;
    const edgeLimit = stage.clientWidth * .32;
    gesture.offset = atEdge ? Math.sign(raw) * Math.min(Math.abs(raw) * .3, edgeLimit) : raw;
    setTrackOffset(gesture.offset);
  });
  stage.addEventListener('pointerup', (event) => endGesture(event, true));
  stage.addEventListener('pointercancel', endGesture);
  stage.addEventListener('lostpointercapture', (event) => { if (event.target === stage) endGesture(event); });

  root.querySelectorAll('[data-technique]').forEach((button) => button.addEventListener('click', () => { technique = button.dataset.technique; applyTechnique(); })); root.querySelectorAll('[data-composition-select]').forEach((button) => button.addEventListener('click', () => { const index = Number(button.dataset.compositionSelect); slideTo(index, index > selected ? 1 : -1); }));
  root.querySelector('[data-composition-previous]').addEventListener('click', () => step(-1)); root.querySelector('[data-composition-next]').addEventListener('click', () => step(1));
  window.addEventListener('keydown', (event) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key) || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.target.closest('input, select, textarea, [contenteditable="true"]')) return;
    const bounds = root.getBoundingClientRect(); const visible = bounds.top < window.innerHeight * .8 && bounds.bottom > window.innerHeight * .2;
    if (!visible) return;
    event.preventDefault(); step(event.key === 'ArrowRight' ? 1 : -1);
  });
  image.addEventListener('load', fitOverlay);
  window.addEventListener('resize', fitOverlay);
  renderPhoto();
};

const setupSiteControlRoom = () => {
  const root = document.querySelector('[data-control-room]'); if (!root) return;
  let status; try { status = JSON.parse(root.dataset.status || '{}'); } catch (_error) { status = {}; }
  let refreshedAt = Date.now(); const repository = 'Lordnibbler/railsblog';
  const escapeHtml = (value) => String(value).replace(/[&<>'"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[character]);
  const clock = root.querySelector('[data-control-clock]'); const refreshAge = root.querySelector('[data-control-refresh]');
  const releaseCreatedAt = Date.parse(clock.dataset.releaseCreatedAt || '');
  const pipelineSyncAge = root.querySelector('[data-pipeline-sync-age]'); const lastSyncAt = Date.parse(pipelineSyncAge?.dataset.lastSync || '');
  const updateClock = () => { const elapsed = Number.isFinite(releaseCreatedAt) ? Math.max(0, Math.floor((Date.now() - releaseCreatedAt) / 1000)) : null; clock.textContent = elapsed === null ? 'metadata unavailable' : `${Math.floor(elapsed / 86400)}d ${String(Math.floor(elapsed % 86400 / 3600)).padStart(2, '0')}h ${String(Math.floor(elapsed % 3600 / 60)).padStart(2, '0')}m ${String(elapsed % 60).padStart(2, '0')}s`; const age = Math.floor((Date.now() - refreshedAt) / 1000); refreshAge.textContent = age < 5 ? 'now' : `${age}s ago`; if (pipelineSyncAge) { const syncAge = Number.isFinite(lastSyncAt) ? Math.max(0, Math.floor((Date.now() - lastSyncAt) / 1000)) : null; pipelineSyncAge.textContent = syncAge === null ? 'No completed sync recorded' : `Last completed ${syncAge < 3600 ? `${Math.max(1, Math.floor(syncAge / 60))}m` : syncAge < 86400 ? `${Math.floor(syncAge / 3600)}h` : `${Math.floor(syncAge / 86400)}d`} ago · ${new Date(lastSyncAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}`; pipelineSyncAge.classList.toggle('is-stale', syncAge !== null && syncAge > 129600); } };
  setInterval(updateClock, 1000); updateClock();

  const formatBytes = (bytes) => { if (!bytes) return '0 KB'; const units = ['B', 'KB', 'MB', 'GB']; const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1); return `${(bytes / 1024 ** index).toFixed(index > 1 ? 1 : 0)} ${units[index]}`; };
  const refreshBrowserPerformance = () => {
    const navigation = performance.getEntriesByType('navigation')[0]; const resources = performance.getEntriesByType('resource');
    if (navigation) {
      const complete = navigation.loadEventEnd || performance.now(); const ttfb = navigation.responseStart - navigation.requestStart;
      root.querySelector('[data-perf-navigation]').textContent = `${Math.round(complete - navigation.startTime)} ms`;
      root.querySelector('[data-perf-dom]').textContent = `DOM ready ${Math.round(navigation.domContentLoadedEventEnd - navigation.startTime)} ms`;
      root.querySelector('[data-perf-server]').textContent = `${Math.round(ttfb)} ms TTFB`;
    }
    const transferred = resources.reduce((sum, entry) => sum + (entry.transferSize || 0), navigation?.transferSize || 0);
    root.querySelector('[data-perf-transfer]').textContent = formatBytes(transferred);
    root.querySelector('[data-perf-resources]').textContent = `${resources.length} resources observed by this browser`;
    root.querySelector('[data-new-relic-browser]').textContent = window.newrelic ? 'Browser agent active on this page' : 'Browser agent not detected on this page';
  };

  const refreshProviderTelemetry = async () => {
    const circleState = root.querySelector('[data-circleci-state]'); const circleSummary = root.querySelector('[data-circleci-summary]'); const circleRuns = root.querySelector('[data-circleci-runs]'); const newRelicState = root.querySelector('[data-new-relic-state]'); const deployments = root.querySelector('[data-deploy-feed]');
    try {
      const response = await fetch('/api/v1/operations'); if (!response.ok) throw new Error(`Telemetry returned ${response.status}`); const telemetry = await response.json();
      if (telemetry.circleci?.connected) {
        const runs = telemetry.circleci.runs || []; const durations = runs.map((run) => Number(run.duration)).filter(Number.isFinite); const average = durations.length ? durations.reduce((sum, duration) => sum + duration, 0) / durations.length : 0; const maximum = Math.max(...durations, 1);
        circleState.textContent = durations.length ? `${Math.round(average)} sec average` : 'Connected · no recent runs'; circleSummary.textContent = `${runs.length} recent workflow runs`;
        circleRuns.replaceChildren(...runs.slice().reverse().map((run) => { const bar = document.createElement('i'); bar.style.height = `${Math.max(8, Number(run.duration || 0) / maximum * 100)}%`; bar.className = `is-${run.status || 'unknown'}`; bar.title = `${run.status || 'unknown'} · ${Math.round(run.duration || 0)} sec`; return bar; }));
        const successfulDeploys = runs.filter((run) => run.status === 'success').slice(0, 4);
        deployments.innerHTML = successfulDeploys.length ? successfulDeploys.map((run) => { const deployedAt = new Date(run.stopped_at || run.created_at); const date = Number.isNaN(deployedAt.valueOf()) ? 'Time unavailable' : deployedAt.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }); const details = [`${Math.round(run.duration || 0)} sec`, run.branch || 'default branch']; if (Number.isFinite(Number(run.credits_used))) details.push(`${run.credits_used} credits`); return `<a href="https://app.circleci.com/pipelines/github/${repository}" target="_blank" rel="noopener"><i class="bx bx-check-circle"></i><span><b>Production deploy</b><small>${escapeHtml(date)} · ${escapeHtml(details.join(' · '))}</small></span><strong>${escapeHtml(String(run.id || '').slice(0, 8))}</strong></a>`; }).join('') : '<div class="control-unavailable"><i class="bx bx-history"></i><span>No successful deployments found</span><small>CircleCI returned no successful workflow runs for this branch.</small></div>';
      } else { circleState.textContent = telemetry.circleci?.state === 'unavailable' ? 'Temporarily unavailable' : 'Token not configured'; circleSummary.textContent = telemetry.circleci?.reason || 'Server-side integration disconnected'; circleRuns.replaceChildren(); deployments.innerHTML = '<div class="control-unavailable"><i class="bx bx-lock-alt"></i><span>CircleCI deployment history unavailable</span><small>Configure the server-side CircleCI token to load releases.</small></div>'; }
      if (telemetry.new_relic?.connected) {
        const metrics = telemetry.new_relic.metrics || {}; newRelicState.textContent = `${Math.round(metrics.response_ms || 0)} ms average`;
        root.querySelector('[data-new-relic-browser]').textContent = `P95 ${Math.round(metrics.p95_ms || 0)} ms · ${Number(metrics.rpm || 0).toFixed(1)} rpm · ${Number(metrics.error_rate || 0).toFixed(2)}% errors`;
      } else if (!status.integrations?.new_relic) { newRelicState.textContent = 'Not configured'; }
    } catch (_error) { circleState.textContent = 'Telemetry unavailable'; circleSummary.textContent = 'The site remains operational; provider history could not be loaded.'; deployments.innerHTML = '<div class="control-unavailable"><i class="bx bx-cloud-off"></i><span>CircleCI deployment history unavailable</span><small>The provider could not be reached.</small></div>'; }
  };

  const githubRequest = async (path) => { const response = await fetch(`https://api.github.com/repos/${repository}${path}`, { headers: { Accept: 'application/vnd.github+json' } }); if (!response.ok) throw new Error(`GitHub returned ${response.status}`); return response.json(); };
  const refreshGithub = async () => {
    const feed = root.querySelector('[data-github-feed]');
    try {
      const commits = await githubRequest('/commits?per_page=5');
      feed.replaceChildren(...commits.map((commit) => { const item = document.createElement('a'); item.href = commit.html_url; item.target = '_blank'; item.rel = 'noopener'; item.innerHTML = `<i class="bx bx-git-commit"></i><div><strong>${escapeHtml(commit.commit.message.split('\n')[0])}</strong><span>${escapeHtml(commit.sha.slice(0, 7))} · ${escapeHtml(new Date(commit.commit.author.date).toLocaleDateString())}</span></div>`; return item; }));
      const combined = await githubRequest(`/commits/${commits[0].sha}/status`); const buildState = document.createElement('div'); buildState.className = `build-state build-state-${combined.state}`; buildState.innerHTML = `<i></i><span>Latest commit status</span><strong>${combined.state}</strong>`; feed.prepend(buildState);
    } catch (error) { feed.innerHTML = `<div class="control-unavailable"><i class="bx bx-cloud-off"></i><span>Public GitHub activity unavailable</span><small>${escapeHtml(error.message)}</small></div>`; }
    refreshedAt = Date.now(); updateClock();
  };
  const refreshAll = () => { refreshBrowserPerformance(); refreshProviderTelemetry(); refreshGithub(); };
  root.querySelector('[data-control-refresh-button]').addEventListener('click', refreshAll); window.setTimeout(refreshBrowserPerformance, 0); window.setInterval(refreshBrowserPerformance, 5000); refreshProviderTelemetry(); refreshGithub();
};


document.addEventListener('turbo:load', () => { setupCompositionStudio(); setupSiteControlRoom(); setupRidesSimulation(); });
