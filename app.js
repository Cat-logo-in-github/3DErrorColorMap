// Dataset configuration - Add your CSV files here
const datasets = [
  {
    name: 'Calcium',
    file: 'loocv_points_ca.csv',
    description: 'Calcium Dataset'
  },
  {
    name: 'Magnesium',
    file: 'loocv_points_mg.csv',
    description: 'Magnesium Dataset'
  },
  {
    name: 'Titanium',
    file: 'loocv_points_ti.csv',
    description: 'Titanium Dataset'
  }
];

// Global variables
let currentDatasetIndex = 0;
let dataTable;
let applicationData = {};
let surfaceGrid = [];
let normalizedOriginalPoints = [];
let showClickedInfo = false;
let clickedPointInfo = null;

let settings = {
  heightScale: 1.0,
  surfaceTransparency: 85,
  showWireframe: false,
  showOriginalPoints: true,
  showAxes: true,
  showGrid: true,
  autoRotate: false,
  ambientLight: 40,
  directionalLight: 60
};

let rotationAngle = 0;
let isGeneratingSurface = false;
const canvasSize = 400;

// P5.js preload function - loads the current dataset
function preload() {
  loadCurrentDataset();
}

function loadCurrentDataset() {
  const datasetFile = datasets[currentDatasetIndex].file;
  console.log(`Loading dataset: ${datasetFile}`);
  
  // Update loading status
  const loadingStatus = document.getElementById('loadingStatus');
  if (loadingStatus) {
    loadingStatus.textContent = 'Loading...';
  }
  
  // Load the CSV file with headers
  dataTable = loadTable(datasetFile, 'csv', 'header', () => {
    console.log(`Successfully loaded: ${datasetFile}`);
    parseTableToApplicationData();
    generateSurface();
    updateUIElements();
    
    // Hide loading overlay
    const loadingOverlay = document.getElementById('loadingOverlay');
    if (loadingOverlay) {
      loadingOverlay.classList.add('hidden');
    }
    
    // Update loading status
    if (loadingStatus) {
      loadingStatus.textContent = 'Complete';
    }
  }, (error) => {
    console.error(`Error loading ${datasetFile}:`, error);
    if (loadingStatus) {
      loadingStatus.textContent = 'Error loading dataset';
    }
  });
}

function parseTableToApplicationData() {
  // Initialize application data structure
  applicationData.originalPoints = [];
  applicationData.gridResolution = 50;
  
  let eastings = [];
  let northings = [];
  let cas = [];
  let errors = [];

  // Parse CSV data
  for (let r = 0; r < dataTable.getRowCount(); r++) {
    let easting = parseFloat(dataTable.getString(r, 'Easting'));
    let northing = parseFloat(dataTable.getString(r, 'Northing'));
    let actualCa = parseFloat(dataTable.getString(r, 'Actual'));
    let percentageError = parseFloat(dataTable.getString(r, 'Percentage Error'));

    if (!isNaN(easting) && !isNaN(northing) && !isNaN(actualCa) && !isNaN(percentageError)) {
      applicationData.originalPoints.push({
        easting: easting,
        northing: northing,
        actualCa: actualCa,
        percentageError: percentageError
      });

      eastings.push(easting);
      northings.push(northing);
      cas.push(actualCa);
      errors.push(percentageError);
    }
  }

  // Calculate bounds dynamically
  applicationData.bounds = {
    xMin: Math.min(...eastings),
    xMax: Math.max(...eastings),
    yMin: Math.min(...northings),
    yMax: Math.max(...northings),
    caMin: Math.min(...cas),
    caMax: Math.max(...cas),
    errorMin: Math.min(...errors),
    errorMax: Math.max(...errors)
  };

  // Color classification for error ranges
  applicationData.colorClassification = [
    { range: [0, 5], label: "Low Error", rgb: [0, 128, 0] },
    { range: [5, 15], label: "Low-Med Error", rgb: [0, 180, 140] },
    { range: [15, 25], label: "Medium Error", rgb: [120, 200, 80] },
    { range: [25, 35], label: "Med-High Error", rgb: [255, 230, 0] },
    { range: [35, 45], label: "High Error", rgb: [204, 142, 0] },
    { range: [45, 55], label: "Very High Error", rgb: [150, 75, 0] },
    { range: [55, 65], label: "Critical Error", rgb: [180, 40, 40] },
    { range: [65, 75], label: "Severe Error", rgb: [220, 20, 60] },
    { range: [75, 100], label: "Extreme Error", rgb: [139, 0, 0] }
  ];

  // Generate axis labels dynamically
  applicationData.axisLabels = {
    easting: generateAxisLabels(applicationData.bounds.xMin, applicationData.bounds.xMax, 5),
    northing: generateAxisLabels(applicationData.bounds.yMin, applicationData.bounds.yMax, 5),
    calcium: generateAxisLabels(applicationData.bounds.caMin, applicationData.bounds.caMax, 6)
  };

  console.log(`Parsed ${applicationData.originalPoints.length} data points`);
}

function generateAxisLabels(min, max, count) {
  const labels = [];
  const step = (max - min) / (count - 1);
  for (let i = 0; i < count; i++) {
    labels.push(Math.round(min + (step * i)));
  }
  return labels;
}

// P5.js setup function
function setup() {
  let canvas = createCanvas(900, 700, WEBGL);
  canvas.parent('p5-container');
  
  colorMode(RGB, 255, 255, 255, 100);
  
  // Initialize UI elements
  createDatasetSelector();
  initializeControls();
  createAxisLabels();
  
  // Generate initial surface if data is loaded
  if (applicationData.originalPoints && applicationData.originalPoints.length > 0) {
    generateSurface();
    updateUIElements();
  }
}

function createDatasetSelector() {
  const selector = document.getElementById('datasetSelect');
  if (!selector) return;
  
  // Clear existing options
  selector.innerHTML = '';
  
  // Populate with dataset options
  datasets.forEach((dataset, index) => {
    const option = document.createElement('option');
    option.value = index;
    option.textContent = dataset.name;
    selector.appendChild(option);
  });
  
  // Set current selection
  selector.value = currentDatasetIndex;
  
  // Add event listener for dataset changes
  selector.addEventListener('change', (e) => {
    const newIndex = parseInt(e.target.value);
    if (newIndex !== currentDatasetIndex) {
      currentDatasetIndex = newIndex;
      
      // Show loading overlay
      const loadingOverlay = document.getElementById('loadingOverlay');
      if (loadingOverlay) {
        loadingOverlay.classList.remove('hidden');
      }
      
      // Load new dataset
      loadCurrentDataset();
    }
  });
}

function updateUIElements() {
  // Update coordinate system info
  const eastingRange = document.getElementById('eastingRange');
  const northingRange = document.getElementById('northingRange');
  const calciumRange = document.getElementById('calciumRange');
  
  if (eastingRange && applicationData.bounds) {
    eastingRange.textContent = `${applicationData.bounds.xMin.toLocaleString()} → ${applicationData.bounds.xMax.toLocaleString()}`;
  }
  
  if (northingRange && applicationData.bounds) {
    northingRange.textContent = `${applicationData.bounds.yMin.toLocaleString()} → ${applicationData.bounds.yMax.toLocaleString()}`;
  }
  
  if (calciumRange && applicationData.bounds) {
    calciumRange.textContent = `${Math.round(applicationData.bounds.caMin)} → ${Math.round(applicationData.bounds.caMax)}`;
  }
  
  // Update dataset info
  updateSurfaceInfo();
  generateDiscreteLegend();
}

// P5.js draw function
function draw() {
  background(248, 248, 248);
  
  // Set up lighting
  ambientLight(settings.ambientLight * 2.55);
  directionalLight(255, 255, 255, -0.5, -1, -0.5);
  
  // Auto rotation
  if (settings.autoRotate) {
    rotationAngle += 0.005;
    rotateY(rotationAngle);
  } else {
    orbitControl();
  }
  
  // Draw coordinate axes WITHOUT text labels
  if (settings.showAxes) {
    drawCoordinateAxesSimple();
  }
  
  // Draw reference grid
  if (settings.showGrid) {
    drawReferenceGrid();
  }
  
  // Draw the continuous surface
  if (surfaceGrid.length > 0) {
    drawContinuousSurface();
  }
  
  // Draw original data points as small spheres
  if (settings.showOriginalPoints) {
    drawOriginalPoints();
  }
  
  // Update DOM overlay for point information
  displayClickedPointInfoDOM();
}

function generateSurface() {
  if (!applicationData.originalPoints || applicationData.originalPoints.length === 0) {
    console.log("No data points to generate surface");
    return;
  }
  
  isGeneratingSurface = true;
  const resolution = applicationData.gridResolution;
  const bounds = applicationData.bounds;
  const originalPoints = applicationData.originalPoints;
  
  // Create normalized original points
  normalizedOriginalPoints = originalPoints.map(point => ({
    ...point,
    x: map(point.easting, bounds.xMin, bounds.xMax, -canvasSize/2, canvasSize/2),
    z: map(point.northing, bounds.yMin, bounds.yMax, -canvasSize/2, canvasSize/2),
    y: -map(point.actualCa, bounds.caMin, bounds.caMax, 0, canvasSize/3)
  }));
  
  // Generate grid using IDW interpolation
  surfaceGrid = [];
  for (let row = 0; row < resolution; row++) {
    surfaceGrid[row] = [];
    for (let col = 0; col < resolution; col++) {
      // Calculate world coordinates for this grid point
      const worldX = map(col, 0, resolution - 1, bounds.xMin, bounds.xMax);
      const worldZ = map(row, 0, resolution - 1, bounds.yMin, bounds.yMax);
      
      // Apply IDW interpolation
      const interpolated = idwInterpolation(worldX, worldZ, originalPoints);
      
      // Convert to normalized 3D coordinates
      const normalizedX = map(worldX, bounds.xMin, bounds.xMax, -canvasSize/2, canvasSize/2);
      const normalizedZ = map(worldZ, bounds.yMin, bounds.yMax, -canvasSize/2, canvasSize/2);
      const normalizedY = -map(interpolated.ca, bounds.caMin, bounds.caMax, 0, canvasSize/3);
      
      surfaceGrid[row][col] = {
        x: normalizedX,
        y: normalizedY,
        z: normalizedZ,
        ca: interpolated.ca,
        error: interpolated.error,
        worldX: worldX,
        worldZ: worldZ
      };
    }
  }
  
  isGeneratingSurface = false;
  console.log(`Generated surface grid: ${resolution}x${resolution}`);
}

function idwInterpolation(x, z, points, power = 2) {
  let weightedSumCa = 0;
  let weightedSumError = 0;
  let totalWeight = 0;
  
  for (let point of points) {
    const distance = Math.sqrt(
      Math.pow(x - point.easting, 2) + Math.pow(z - point.northing, 2)
    );
    
    if (distance === 0) {
      return { ca: point.actualCa, error: point.percentageError };
    }
    
    const weight = 1 / Math.pow(distance, power);
    weightedSumCa += weight * point.actualCa;
    weightedSumError += weight * point.percentageError;
    totalWeight += weight;
  }
  
  return {
    ca: weightedSumCa / totalWeight,
    error: weightedSumError / totalWeight
  };
}

function getDiscreteErrorColor(error) {
  if (!applicationData.colorClassification) {
    return { r: 128, g: 128, b: 128, label: "Unknown" };
  }
  
  // Find the appropriate color classification
  for (let classification of applicationData.colorClassification) {
    if (error >= classification.range[0] && error < classification.range[1]) {
      return {
        r: classification.rgb[0],
        g: classification.rgb[1],
        b: classification.rgb[2],
        label: classification.label
      };
    }
  }
  
  // Fallback for values at the exact upper bound
  const lastClass = applicationData.colorClassification[applicationData.colorClassification.length - 1];
  return {
    r: lastClass.rgb[0],
    g: lastClass.rgb[1],
    b: lastClass.rgb[2],
    label: lastClass.label
  };
}

function drawContinuousSurface() {
  const resolution = applicationData.gridResolution;
  
  if (settings.showWireframe) {
    stroke(100, 100, 100);
    strokeWeight(0.5);
    noFill();
  } else {
    noStroke();
  }
  
  // Create triangulated mesh surface using TRIANGLE_STRIP
  for (let row = 0; row < resolution - 1; row++) {
    beginShape(TRIANGLE_STRIP);
    
    for (let col = 0; col < resolution; col++) {
      // Get current and next row points
      const current = surfaceGrid[row][col];
      const next = surfaceGrid[row + 1][col];
      
      // Get discrete colors based on error values
      const currentColor = getDiscreteErrorColor(current.error);
      const nextColor = getDiscreteErrorColor(next.error);
      
      // Add vertices for triangle strip
      if (!settings.showWireframe) {
        fill(currentColor.r, currentColor.g, currentColor.b, settings.surfaceTransparency);
      }
      vertex(current.x, current.y * settings.heightScale, current.z);
      
      if (!settings.showWireframe) {
        fill(nextColor.r, nextColor.g, nextColor.b, settings.surfaceTransparency);
      }
      vertex(next.x, next.y * settings.heightScale, next.z);
    }
    
    endShape();
  }
}

function drawOriginalPoints() {
  normalizedOriginalPoints.forEach(point => {
    push();
    translate(point.x, point.y * settings.heightScale + 2, point.z);
    
    // Small sphere as measurement point
    const sphereRadius = 2;
    
    // Color based on discrete error classification
    const color = getDiscreteErrorColor(point.percentageError);
    fill(color.r, color.g, color.b, 90);
    stroke(0, 0, 0);
    strokeWeight(0.5);
    
    sphere(sphereRadius);
    pop();
  });
}

// Simplified coordinate axes without text labels
function drawCoordinateAxesSimple() {
  if (!applicationData.bounds || !applicationData.axisLabels) return;
  
  stroke(0, 0, 0);
  strokeWeight(2);
  
  // --- X-axis (Easting) - Red ---
  push();
  stroke(150, 0, 0);
  line(-canvasSize / 2, canvasSize / 6, 0, canvasSize / 2, canvasSize / 6, 0);
  
  const eastingLabels = applicationData.axisLabels.easting;
  for (let i = 0; i < eastingLabels.length; i++) {
    const x = map(eastingLabels[i], applicationData.bounds.xMin, applicationData.bounds.xMax, -canvasSize / 2, canvasSize / 2);
    line(x, canvasSize / 6 - 5, 0, x, canvasSize / 6 + 5, 0);
  }
  pop();
  
  // --- Y-axis (Calcium) - Green ---
  push();
  stroke(0, 150, 0);
  line(0, canvasSize / 6, 0, 0, -canvasSize / 3 * settings.heightScale, 0);
  
  const calciumLabels = applicationData.axisLabels.calcium;
  for (let i = 0; i < calciumLabels.length; i++) {
    const y = -map(calciumLabels[i], applicationData.bounds.caMin, applicationData.bounds.caMax, 0, canvasSize / 3) * settings.heightScale;
    line(-5, y, 0, 5, y, 0);
  }
  pop();
  
  // --- Z-axis (Northing) - Blue ---
  push();
  stroke(0, 0, 150);
  line(0, canvasSize / 6, -canvasSize / 2, 0, canvasSize / 6, canvasSize / 2);
  
  const northingLabels = applicationData.axisLabels.northing;
  for (let i = 0; i < northingLabels.length; i++) {
    const z = map(northingLabels[i], applicationData.bounds.yMin, applicationData.bounds.yMax, -canvasSize / 2, canvasSize / 2);
    line(0, canvasSize / 6 - 5, z, 0, canvasSize / 6 + 5, z);
  }
  pop();
}

function drawReferenceGrid() {
  stroke(200, 200, 200, 50);
  strokeWeight(0.5);
  
  // Grid lines on the base plane
  const gridSpacing = canvasSize / 10;
  for (let i = -canvasSize/2; i <= canvasSize/2; i += gridSpacing) {
    line(i, canvasSize/6, -canvasSize/2, i, canvasSize/6, canvasSize/2);
    line(-canvasSize/2, canvasSize/6, i, canvasSize/2, canvasSize/6, i);
  }
}

// Create axis labels using DOM elements
function createAxisLabels() {
  // Create axis label elements if they don't exist
  if (!document.getElementById('easting-label')) {
    const eastingLabel = document.createElement('div');
    eastingLabel.id = 'easting-label';
    eastingLabel.className = 'axis-label';
    eastingLabel.textContent = 'Easting (m)';
    eastingLabel.style.cssText = `
      position: absolute;
      bottom: 30px;
      left: 50%;
      transform: translateX(-50%);
      color: #ff6666;
      font-family: Arial, sans-serif;
      font-size: 12px;
      font-weight: bold;
      pointer-events: none;
      text-shadow: 1px 1px 2px rgba(0,0,0,0.8);
      z-index: 1000;
    `;
    document.body.appendChild(eastingLabel);
  }
  
  if (!document.getElementById('northing-label')) {
    const northingLabel = document.createElement('div');
    northingLabel.id = 'northing-label';
    northingLabel.className = 'axis-label';
    northingLabel.textContent = 'Northing (m)';
    northingLabel.style.cssText = `
      position: absolute;
      bottom: 40%;
      right: 100px;
      transform: translateY(50%) rotate(90deg);
      transform-origin: center;
      color: #6666ff;
      font-family: Arial, sans-serif;
      font-size: 12px;
      font-weight: bold;
      pointer-events: none;
      text-shadow: 1px 1px 2px rgba(0,0,0,0.8);
      z-index: 1000;
    `;
    document.body.appendChild(northingLabel);
  }
  
  if (!document.getElementById('calcium-label')) {
    const calciumLabel = document.createElement('div');
    calciumLabel.id = 'calcium-label';
    calciumLabel.className = 'axis-label';
    calciumLabel.textContent = 'Ca (mg/L)';
    calciumLabel.style.cssText = `
      position: absolute;
      top: 100px;
      left: 20px;
      transform: rotate(-90deg);
      transform-origin: center;
      color: #66ff66;
      font-family: Arial, sans-serif;
      font-size: 12px;
      font-weight: bold;
      pointer-events: none;
      text-shadow: 1px 1px 2px rgba(0,0,0,0.8);
      z-index: 1000;
    `;
    document.body.appendChild(calciumLabel);
  }
  
  // Create info overlay if it doesn't exist
  if (!document.getElementById('info-overlay')) {
    const infoOverlay = document.createElement('div');
    infoOverlay.id = 'info-overlay';
    infoOverlay.style.cssText = `
      position: absolute;
      top: 20px;
      left: 20px;
      background: rgba(70, 130, 180, 0.95);
      color: white;
      padding: 12px;
      border-radius: 8px;
      font-family: Arial, sans-serif;
      font-size: 12px;
      pointer-events: none;
      z-index: 1000;
      display: none;
      box-shadow: 0 4px 8px rgba(0,0,0,0.3);
      border: 1px solid rgba(255,255,255,0.2);
      min-width: 250px;
    `;
    document.body.appendChild(infoOverlay);
  }
}

// DOM-based point information display (replaces WEBGL text rendering)
function displayClickedPointInfoDOM() {
  const overlay = document.getElementById('info-overlay');
  
  if (showClickedInfo && clickedPointInfo && overlay) {
    console.log("Showing DOM overlay with data:", clickedPointInfo);
    
    let errorColor = getDiscreteErrorColor(clickedPointInfo.error);
    
    overlay.innerHTML = `
      <div style="font-weight: bold; margin-bottom: 8px; font-size: 14px;">📍 Point Information</div>
      <div style="margin-bottom: 4px;">Easting: <strong>${clickedPointInfo.easting.toFixed(2)}</strong> m</div>
      <div style="margin-bottom: 4px;">Northing: <strong>${clickedPointInfo.northing.toFixed(2)}</strong> m</div>
      <div style="margin-bottom: 4px;">Calcium: <strong>${clickedPointInfo.calcium.toFixed(1)}</strong> units</div>
      <div style="margin-bottom: 4px; color: rgb(${errorColor.r}, ${errorColor.g}, ${errorColor.b}); font-weight: bold;">
        Error: ${clickedPointInfo.error.toFixed(2)}% (${errorColor.label})
      </div>
      <div style="margin-bottom: 6px; font-style: italic;">
        ${clickedPointInfo.isOriginal ? 'Type: ✓ Original measurement' : 'Type: ○ Interpolated point'}
      </div>
      <div style="font-size: 10px; opacity: 0.8; border-top: 1px solid rgba(255,255,255,0.3); padding-top: 4px; margin-top: 4px;">
        Press 'H' to hide this information
      </div>
    `;
    
    overlay.style.display = 'block';
  } else if (overlay) {
    overlay.style.display = 'none';
  }
}

function generateDiscreteLegend() {
  const legendContainer = document.getElementById('legendItems');
  if (!legendContainer || !applicationData.colorClassification) return;
  
  legendContainer.innerHTML = '';
  
  applicationData.colorClassification.forEach(classification => {
    const legendItem = document.createElement('div');
    legendItem.className = 'legend-item';
    
    const colorBox = document.createElement('div');
    colorBox.className = 'legend-item__color';
    colorBox.style.backgroundColor = `rgb(${classification.rgb[0]}, ${classification.rgb[1]}, ${classification.rgb[2]})`;
    
    const range = document.createElement('span');
    range.className = 'legend-item__range';
    range.textContent = `${classification.range[0]}-${classification.range[1]}%`;
    
    const label = document.createElement('span');
    label.className = 'legend-item__label';
    label.textContent = classification.label;
    
    legendItem.appendChild(colorBox);
    legendItem.appendChild(range);
    legendItem.appendChild(label);
    
    legendContainer.appendChild(legendItem);
  });
}

function initializeControls() {
  // Height scale control
  const heightScaleSlider = document.getElementById('heightScale');
  const heightScaleValue = document.getElementById('heightScaleValue');
  if (heightScaleSlider && heightScaleValue) {
    heightScaleSlider.addEventListener('input', (e) => {
      settings.heightScale = parseFloat(e.target.value);
      heightScaleValue.textContent = settings.heightScale.toFixed(1);
    });
  }
  
  // Surface transparency control
  const transparencySlider = document.getElementById('surfaceTransparency');
  const transparencyValue = document.getElementById('surfaceTransparencyValue');
  if (transparencySlider && transparencyValue) {
    transparencySlider.addEventListener('input', (e) => {
      settings.surfaceTransparency = parseInt(e.target.value);
      transparencyValue.textContent = settings.surfaceTransparency + '%';
    });
  }
  
  // Wireframe checkbox
  const wireframeCheckbox = document.getElementById('showWireframe');
  if (wireframeCheckbox) {
    wireframeCheckbox.addEventListener('change', (e) => {
      settings.showWireframe = e.target.checked;
    });
  }
  
  // Original points checkbox
  const pointsCheckbox = document.getElementById('showOriginalPoints');
  if (pointsCheckbox) {
    pointsCheckbox.addEventListener('change', (e) => {
      settings.showOriginalPoints = e.target.checked;
    });
  }
  
  // Axes checkbox
  const axesCheckbox = document.getElementById('showAxes');
  if (axesCheckbox) {
    axesCheckbox.addEventListener('change', (e) => {
      settings.showAxes = e.target.checked;
      // Show/hide DOM axis labels
      const axisLabels = document.querySelectorAll('.axis-label');
      axisLabels.forEach(label => {
        label.style.display = e.target.checked ? 'block' : 'none';
      });
    });
  }
  
  // Grid checkbox
  const gridCheckbox = document.getElementById('showGrid');
  if (gridCheckbox) {
    gridCheckbox.addEventListener('change', (e) => {
      settings.showGrid = e.target.checked;
    });
  }
  
  // Auto rotate checkbox
  const autoRotateCheckbox = document.getElementById('autoRotate');
  if (autoRotateCheckbox) {
    autoRotateCheckbox.addEventListener('change', (e) => {
      settings.autoRotate = e.target.checked;
    });
  }
  
  // Ambient light control
  const ambientLightSlider = document.getElementById('ambientLight');
  const ambientLightValue = document.getElementById('ambientLightValue');
  if (ambientLightSlider && ambientLightValue) {
    ambientLightSlider.addEventListener('input', (e) => {
      settings.ambientLight = parseInt(e.target.value);
      ambientLightValue.textContent = settings.ambientLight + '%';
    });
  }
  
  // Directional light control
  const directionalLightSlider = document.getElementById('directionalLight');
  const directionalLightValue = document.getElementById('directionalLightValue');
  if (directionalLightSlider && directionalLightValue) {
    directionalLightSlider.addEventListener('input', (e) => {
      settings.directionalLight = parseInt(e.target.value);
      directionalLightValue.textContent = settings.directionalLight + '%';
    });
  }
}

function updateSurfaceInfo() {
  if (!applicationData.bounds || !applicationData.originalPoints) return;
  
  const bounds = applicationData.bounds;
  const originalPoints = applicationData.originalPoints;
  
  // Calculate approximate surface area
  const eastingRange = bounds.xMax - bounds.xMin;
  const northingRange = bounds.yMax - bounds.yMin;
  const surfaceArea = (eastingRange * northingRange / 1000000).toFixed(2);
  
  const totalPointsElement = document.getElementById('totalPoints');
  const surfaceAreaElement = document.getElementById('surfaceArea');
  const gridResolutionElement = document.getElementById('gridResolution');
  
  if (totalPointsElement) {
    totalPointsElement.textContent = originalPoints.length;
  }
  
  if (surfaceAreaElement) {
    surfaceAreaElement.textContent = `${surfaceArea} km²`;
  }
  
  if (gridResolutionElement) {
    gridResolutionElement.textContent = `${applicationData.gridResolution}×${applicationData.gridResolution}`;
  }
}

function windowResized() {
  resizeCanvas(900, 700);
}

// Mouse click handler
function mouseClicked() {
  if (mouseX >= 0 && mouseX <= width && mouseY >= 0 && mouseY <= height) {
    handleSurfaceClick();
  }
  return false;
}

// ========================================
// POINT PICKING FUNCTIONS
// ========================================

// Main click handler function
function handleSurfaceClick() {
  console.log("=== CLICK DEBUG INFO ===");
  console.log("Mouse position:", mouseX, mouseY);
  console.log("Canvas size:", width, height);
  console.log("Surface grid length:", surfaceGrid.length);
  
  // Method 1: Try to find closest original point first
  let originalPoint = findClosestOriginalPoint(mouseX, mouseY);
  if (originalPoint) {
    console.log("Found original point:", originalPoint);
    clickedPointInfo = originalPoint;
    showClickedInfo = true;
    return;
  }
  
  // Method 2: Simple grid mapping
  let gridPoint = findGridPointSimple(mouseX, mouseY);
  if (gridPoint) {
    console.log("Found grid point:", gridPoint);
    clickedPointInfo = gridPoint;
    showClickedInfo = true;
    return;
  }
  
  console.log("No point found");
}

// Simple method to find closest original point
function findClosestOriginalPoint(mouseX, mouseY) {
  if (!normalizedOriginalPoints || normalizedOriginalPoints.length === 0) {
    console.log("No normalized original points available");
    return null;
  }
  
  let closestPoint = null;
  let minDistance = Infinity;
  
  for (let i = 0; i < normalizedOriginalPoints.length; i++) {
    let point = normalizedOriginalPoints[i];
    
    // Simple 2D distance calculation (ignoring 3D transformations for now)
    let screenX = width/2 + point.x;
    let screenY = height/2 + point.y * settings.heightScale;
    
    let distance = Math.sqrt((mouseX - screenX) * (mouseX - screenX) + (mouseY - screenY) * (mouseY - screenY));
    
    if (distance < 50 && distance < minDistance) { // Increased threshold
      minDistance = distance;
      closestPoint = {
        easting: point.easting,
        northing: point.northing,
        calcium: point.actualCa,
        error: point.percentageError,
        isOriginal: true,
        distance: distance
      };
    }
  }
  
  return closestPoint;
}

// Simple method to find grid point
function findGridPointSimple(mouseX, mouseY) {
  if (!surfaceGrid || surfaceGrid.length === 0) {
    console.log("Surface grid not available");
    return null;
  }
  
  // Map mouse position to grid coordinates (simple approach)
  let normalizedX = mouseX / width;  // 0 to 1
  let normalizedY = mouseY / height; // 0 to 1
  
  // Clamp to valid range
  normalizedX = Math.max(0, Math.min(1, normalizedX));
  normalizedY = Math.max(0, Math.min(1, normalizedY));
  
  // Convert to grid indices
  let gridCol = Math.floor(normalizedX * (surfaceGrid[0].length - 1));
  let gridRow = Math.floor(normalizedY * (surfaceGrid.length - 1));
  
  console.log("Grid indices:", gridRow, gridCol);
  console.log("Grid dimensions:", surfaceGrid.length, "x", surfaceGrid[0].length);
  
  // Get the grid point
  if (surfaceGrid[gridRow] && surfaceGrid[gridRow][gridCol]) {
    let gridPoint = surfaceGrid[gridRow][gridCol];
    console.log("Grid point data:", gridPoint);
    
    return {
      easting: gridPoint.worldX,
      northing: gridPoint.worldZ,
      calcium: gridPoint.ca,
      error: gridPoint.error,
      isOriginal: false,
      gridRow: gridRow,
      gridCol: gridCol
    };
  }
  
  return null;
}

// Keyboard handler
function keyPressed() {
  if (key === 'h' || key === 'H') {
    showClickedInfo = false;
    clickedPointInfo = null;
    console.log("Info hidden");
  }
  
  // Debug key to test data
  if (key === 'd' || key === 'D') {
    console.log("=== DEBUG INFO ===");
    console.log("Current dataset:", datasets[currentDatasetIndex].name);
    console.log("Using DOM overlays for text rendering");
    console.log("surfaceGrid length:", surfaceGrid.length);
    console.log("normalizedOriginalPoints length:", normalizedOriginalPoints.length);
    if (surfaceGrid.length > 0) {
      console.log("First grid point:", surfaceGrid[0][0]);
    }
    if (normalizedOriginalPoints.length > 0) {
      console.log("First original point:", normalizedOriginalPoints[0]);
    }
    console.log("Application data:", applicationData);
  }
}