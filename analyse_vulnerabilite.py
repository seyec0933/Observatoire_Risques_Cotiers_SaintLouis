#!/usr/bin/env python3
"""Croisement indicatif de l'EPR et du NDVI 2025 au milieu de chaque transect."""
import csv, gzip, json
from pathlib import Path
import numpy as np
import rasterio
from pyproj import Transformer
from shapely.geometry import shape, mapping

ROOT=Path(__file__).resolve().parent
TRANSECTS=ROOT/"data/Transects_EPR_LRR.geojson.gz"
RASTER=ROOT/"data/NDVI_Langue_Barbarie_2025_Complet.tif"
OUT=ROOT/"data/Vulnerabilite_Langue_Barbarie_2025.geojson"
CSV_OUT=ROOT/"data/Statistiques_Vulnerabilite_Langue_Barbarie_2025.csv"

def epr_score(v):
    if v <= -1.0: return 3.0, "Forte erosion"
    if v <= -0.2: return 2.0, "Erosion moderee"
    if v <= 0.2: return 1.5, "Stabilite"
    return 1.0, "Accretion"

def ndvi_score(v):
    if v < 0.10: return 3.0, "Vegetation tres faible ou absente"
    if v < 0.30: return 2.3, "Vegetation faible"
    if v < 0.50: return 1.7, "Vegetation moderee"
    return 1.0, "Vegetation dense"

def vuln_class(v):
    if v < 1.50: return "Faible"
    if v < 2.00: return "Moderee"
    if v < 2.50: return "Elevee"
    return "Tres elevee"

def main():
    with gzip.open(TRANSECTS,"rt",encoding="utf-8") as f:
        fc=json.load(f)
    features=fc.get("features",[])
    if not features: raise ValueError("Aucun transect trouvé.")
    output=[]
    with rasterio.open(RASTER) as ds:
        if ds.crs is None: raise ValueError("Le raster NDVI n'a pas de SCR.")
        transform=Transformer.from_crs("EPSG:4326",ds.crs,always_xy=True)
        scale=10000.0 if ds.dtypes[0].startswith(("int","uint")) else 1.0
        if ds.scales and ds.scales[0] not in (None,1.0): scale=float(ds.scales[0])
        for feat in features:
            props=dict(feat.get("properties") or {})
            try: epr=float(props["EPR_m_an"])
            except (KeyError,TypeError,ValueError): continue
            if not np.isfinite(epr): continue
            geom=shape(feat["geometry"])
            if geom.is_empty or geom.geom_type not in ("LineString","MultiLineString"): continue
            mid=geom.interpolate(0.5,normalized=True)
            x,y=transform.transform(mid.x,mid.y)
            pix=next(ds.sample([(x,y)],masked=True))[0]
            if np.ma.is_masked(pix): continue
            ndvi=float(pix)/scale
            if not np.isfinite(ndvi) or ndvi < -1.05 or ndvi > 1.05: continue
            se,ce=epr_score(epr); sv,cv=ndvi_score(ndvi)
            score=0.60*se+0.40*sv
            props.update({
                "NDVI_2025":round(ndvi,4),"Classe_EPR_calc":ce,
                "Classe_vegetation":cv,"Score_EPR":se,
                "Score_vegetation":sv,"Score_vulnerabilite":round(score,3),
                "Classe_vulnerabilite":vuln_class(score),
                "Methode":"0.60*score_EPR + 0.40*score_NDVI"
            })
            output.append({"type":"Feature","geometry":mapping(mid),"properties":props})
    if not output: raise ValueError("Aucun échantillon valide : vérifier SCR, emprise et NoData du NDVI.")
    result={"type":"FeatureCollection","name":"Vulnerabilite_Langue_Barbarie_2025","features":output}
    OUT.write_text(json.dumps(result,ensure_ascii=False),encoding="utf-8")
    classes=["Faible","Moderee","Elevee","Tres elevee"]
    counts={c:sum(f["properties"]["Classe_vulnerabilite"]==c for f in output) for c in classes}
    with CSV_OUT.open("w",newline="",encoding="utf-8-sig") as f:
        w=csv.writer(f,delimiter=";")
        w.writerow(["Classe de vulnerabilite","Nombre de transects","Pourcentage"])
        for c in classes: w.writerow([c,counts[c],round(100*counts[c]/len(output),2)])
        w.writerow(["TOTAL",len(output),100.0])
    print("Transects traités :",len(output))
    for c in classes: print(c,counts[c],f"({100*counts[c]/len(output):.1f} %)")

if __name__=="__main__": main()
