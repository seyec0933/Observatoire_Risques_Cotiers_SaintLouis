```javascript
/* ==========================================
   OBSERVATOIRE DES RISQUES COTIERS
   LANGUE DE BARBARIE - SAINT-LOUIS
========================================== */


/* 1. VERIFICATION DE LEAFLET */

if (typeof L === "undefined") {

    document.getElementById("map-status").textContent =
        "Erreur : la bibliothèque Leaflet n'a pas été chargée.";

    throw new Error("Leaflet indisponible.");

}


/* 2. COORDONNEES DE LA ZONE D'ETUDE */

var latitude = 16.032;
var longitude = -16.515;


/* 3. CREATION DE LA CARTE */

var map = L.map("map", {

    center: [latitude, longitude],

    zoom: 13,

    minZoom: 8,

    maxZoom: 19

});


/* 4. FOND OPENSTREETMAP */

var osm = L.tileLayer(
    "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 19
    }
);


/* 5. FOND SATELLITE ESRI */

var satellite = L.tileLayer(
    "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    {
        attribution: "Tiles &copy; Esri",
        maxZoom: 19
    }
);


/* 6. AFFICHAGE DU FOND PAR DEFAUT */

osm.addTo(map);


/* 7. COUCHE TRAIT DE COTE 2000-2025 */

var traitCoteLayer = L.geoJSON(null, {

    style: function(feature) {

        return {
            color: "#e63946",
            weight: 2.5,
            opacity: 0.9
        };

    },

    onEachFeature: function(feature, layer) {

        var infos = feature.properties || {};

        var contenu = "<h3>Trait de côte</h3>";

        Object.keys(infos).forEach(function(champ) {

            contenu +=
                "<b>" + champ + " :</b> " +
                infos[champ] + "<br>";

        });

        layer.bindPopup(contenu);

    }

});


/* CHARGEMENT DU GEOJSON TRAIT DE COTE */

fetch("data/trait_cote_2000_2025.geojson")

    .then(function(response) {

        if (!response.ok) {
            throw new Error("Fichier trait de côte introuvable.");
        }

        return response.json();

    })

    .then(function(data) {

        traitCoteLayer.addData(data);

        traitCoteLayer.addTo(map);

        console.log("Trait de côte chargé.");

    })

    .catch(function(error) {

        console.error(error);

        document.getElementById("map-status").textContent +=
            " Attention : problème de chargement du trait de côte.";

    });


/* 8. COUCHE STATISTIQUES COTIERES */

var statistiquesLayer = L.geoJSON(null, {

    pointToLayer: function(feature, latlng) {

        return L.circleMarker(latlng, {

            radius: 5,

            fillColor: "#ff8800",

            color: "#ffffff",

            weight: 1,

            opacity: 1,

            fill
