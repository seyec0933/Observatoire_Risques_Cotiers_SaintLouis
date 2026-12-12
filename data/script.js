// ===================================
// 1. INITIALISATION DE LA CARTE
// ===================================

// Coordonnées approximatives de la Langue de Barbarie
var latitude = 16.032;
var longitude = -16.515;

// Création de la carte
var map = L.map('map').setView([latitude, longitude], 13);

// ===================================
// 2. FOND DE CARTE OPENSTREETMAP
// ===================================

var osm = L.tileLayer(
    'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19
    }
);

// Afficher OpenStreetMap par défaut
osm.addTo(map);

// ===================================
// 3. FOND DE CARTE SATELLITE
// ===================================

var satellite = L.tileLayer(
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    {
        attribution: 'Tiles &copy; Esri',
        maxZoom: 19
    }
);

// ===================================
// 4. CONTROLE DES FONDS DE CARTE
// ===================================

var fonds = {
    "OpenStreetMap": osm,
    "Image satellite": satellite
};

L.control.layers(fonds, null, {
    collapsed: false
}).addTo(map);

// ===================================
// 5. ECHELLE CARTOGRAPHIQUE
// ===================================

L.control.scale({
    imperial: false,
    metric: true
}).addTo(map);

// ===================================
// 6. MARQUEUR DE LOCALISATION
// ===================================

var marqueur = L.marker([latitude, longitude]).addTo(map);

marqueur.bindPopup(
    "<b>Langue de Barbarie</b><br>Saint-Louis, Sénégal"
);
