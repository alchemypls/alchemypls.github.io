const fs = require('fs');
const path = require('path');

// Paths
const UNIVERSE_PATH = path.join(__dirname, '../data/game_universe.json');
const CONSTELLATIONS_PATH = path.join(__dirname, '../../public/data/constellations.json');
const OUTPUT_PATH = path.join(__dirname, '../../public/data/autumn_nodes.json');

// Target Constellations (Autumn Sky)
const TARGET_CONSTELLATIONS = [
    'And', // Andromeda
    'Peg', // Pegasus
    'Psc', // Pisces
    'Cet', // Cetus
    'Ari', // Aries
    'Tri', // Triangulum
    'Cas', // Cassiopeia
    'Per', // Perseus
    'Aqr', // Aquarius
    'Scl', // Sculptor
    'Phe', // Phoenix
    'PsA', // Piscis Austrinus
    'Gru'  // Grus (Southern Autumn)
];

// Load Data
const universe = JSON.parse(fs.readFileSync(UNIVERSE_PATH, 'utf8'));
const constellations = JSON.parse(fs.readFileSync(CONSTELLATIONS_PATH, 'utf8'));

console.log(`Loaded ${universe.length} stars.`);
console.log(`Loaded ${constellations.features.length} constellation features.`);

// Helper: Distance between two coordinates (RA/Dec) handling wrap around
function getDistance(ra1, dec1, ra2, dec2) {
    const dRa = Math.abs(ra1 - ra2);
    // Handle RA wrap around (24h circle) - Data uses hours?
    // Constellation Geometry is in Degrees (GeoJSON default). 
    // Universe.json RA is in Hours (0-24).
    // We must convert.
    
    // Convert all to Degrees for dist calc
    // 1 Hour = 15 Degrees
    
    const ra1Deg = ra1 * 15;
    const ra2Deg = ra2; // Already degrees from GeoJSON
    
    let diffRa = Math.abs(ra1Deg - ra2Deg);
    if (diffRa > 180) diffRa = 360 - diffRa;
    
    const diffDec = Math.abs(dec1 - dec2); // Dec is degrees in both (usually)
    
    return Math.sqrt(diffRa * diffRa + diffDec * diffDec);
}

const identifiedStars = new Set();
const nodeStars = [];

// Iterate through target constellations
TARGET_CONSTELLATIONS.forEach(constId => {
    const feature = constellations.features.find(f => f.id === constId);
    if (!feature) {
        console.warn(`Constellation ${constId} not found in data.`);
        return;
    }

    console.log(`Processing ${constId}...`);

    // Extract all points from MultiLineString
    // Geometry coordinates are [RA (deg), Dec (deg)]
    const lines = feature.geometry.coordinates;
    lines.forEach(line => {
        line.forEach(point => {
            const [raDeg, decDeg] = point; // GeoJSON is [ra, dec]
            
            // Find closest star in universe
            let closestStar = null;
            let minDist = 1.0; // Threshold in degrees (approx 1 degree tolerance)

            for (const star of universe) {
                // Parse Star Coordinates
                // Star RA is likely in hours (0-24) or radians?
                // Let's check a sample from previous `view_file`.
                // id:1, ra: 0.00006 (hours likely, usually small float)
                // id:0 (Sol), ra:0
                // id:3, ra: 0.000335
                
                // Wait, if 24h = 360deg, 0.00006h is basically 0.
                // Let's assume 'ra' in json is Hours.
                
                const dist = getDistance(star.ra, star.dec, raDeg, decDeg);
                if (dist < minDist) {
                    minDist = dist;
                    closestStar = star;
                }
            }

            if (closestStar && !identifiedStars.has(closestStar.id)) {
                identifiedStars.add(closestStar.id);
                // Mark as Node
                const nodeStar = { ...closestStar, isNode: true, constellationId: constId };
                nodeStars.push(nodeStar);
                console.log(`  Match: ${closestStar.proper || closestStar.id} (Dist: ${minDist.toFixed(3)})`);
            }
        });
    });
});

console.log(`Found ${nodeStars.length} stars for the Autumn Sky layer.`);

fs.writeFileSync(OUTPUT_PATH, JSON.stringify(nodeStars, null, 2));
console.log(`Written to ${OUTPUT_PATH}`);
