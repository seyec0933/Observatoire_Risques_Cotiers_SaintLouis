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

// Coordonnées approximatives de la Langue de Barbarie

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


/* 7. CONTROLE DES FONDS DE CARTE */

var fonds = {

    "OpenStreetMap": osm,

    "Image satellite": satellite

};

L.control.layers(

    fonds,

    null,

    {

        collapsed: false

    }

).addTo(map);


/* 8. ECHELLE CARTOGRAPHIQUE */

L.control.scale({

    imperial: false,

    metric: true

}).addTo(map);


/* 9. MARQUEUR DE LOCALISATION */

var marqueur = L.marker([latitude, longitude]).addTo(map);


marqueur.bindPopup(

    "<b>Langue de Barbarie</b><br>" +

    "Saint-Louis, Sénégal<br>" +

    "Zone d'étude du projet."

);


/* 10. AFFICHAGE INITIAL DU MARQUEUR */

marqueur.openPopup();


/* 11. MESSAGE DE CONFIRMATION */

document.getElementById("map-status").textContent =

    "Carte chargée : Langue de Barbarie, Saint-Louis.";


/* 12. AJUSTEMENT DE LA CARTE */

setTimeout(function () {

    map.invalidateSize();

}, 300);
