// ===================================
// INITIALISATION DE LA CARTE
// ===================================

// Coordonnées de la Langue de Barbarie
var latitude = 16.032;
var longitude = -16.515;

// Création de la carte
var map = L.map('map').setView([latitude, longitude], 12);

// ===================================
// FOND DE CARTE OPENSTREETMAP
// ===================================

var osm = L.tileLayer(
    'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19
    }
);

osm.addTo(map);

// ===================================
// FOND DE CARTE SATELLITE
// ===================================

var satellite = L.tileLayer(
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    {
        attribution: 'Tiles &copy; Esri',
        maxZoom: 19
    }
);

// ===================================
// CONTROLE DES COUCHES
// ===================================

var fonds = {
    "OpenStreetMap": osm,
    "Image satellite": satellite
};

L.control.layers(fonds).addTo(map);
