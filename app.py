from flask import Flask, render_template, request, jsonify
import os
import requests
import math
import time

app = Flask(__name__)


# =========================================================
# HOME
# =========================================================

@app.route("/")
def home():
    return render_template("index.html")


# =========================================================
# RECEIVE CURRENT LOCATION
# =========================================================

@app.route("/location", methods=["POST"])
def location():

    data = request.get_json(silent=True) or {}

    latitude = data.get("latitude")
    longitude = data.get("longitude")

    if latitude is None or longitude is None:
        return jsonify({
            "success": False,
            "message": "Location coordinates missing."
        }), 400

    return jsonify({
        "success": True,
        "message": "Location received successfully.",
        "latitude": latitude,
        "longitude": longitude
    })


# =========================================================
# GEOCODE LOCATION
# =========================================================

@app.route("/geocode", methods=["POST"])
def geocode():

    data = request.get_json(silent=True) or {}

    location_name = str(
        data.get("location", "")
    ).strip()

    if not location_name:
        return jsonify({
            "success": False,
            "message": "Please enter a location."
        }), 400

    url = "https://nominatim.openstreetmap.org/search"

    params = {
        "q": location_name,
        "format": "json",
        "limit": 1,
        "addressdetails": 1
    }

    headers = {
        "User-Agent": "NatureDiscovery/1.0"
    }

    try:

        response = requests.get(
            url,
            params=params,
            headers=headers,
            timeout=15
        )

        response.raise_for_status()

        results = response.json()

        if not results:

            return jsonify({
                "success": False,
                "message": "Location not found."
            })

        result = results[0]

        return jsonify({
            "success": True,
            "latitude": float(result["lat"]),
            "longitude": float(result["lon"]),
            "name": result.get(
                "display_name",
                location_name
            )
        })

    except requests.RequestException as error:

        print("Geocoding error:", error)

        return jsonify({
            "success": False,
            "message": "Location search service is temporarily unavailable."
        }), 500


# =========================================================
# LOCATION SUGGESTIONS
# =========================================================

@app.route("/suggest", methods=["GET"])
def suggest():

    query = request.args.get(
        "q",
        ""
    ).strip()

    if len(query) < 2:

        return jsonify({
            "success": True,
            "suggestions": []
        })

    url = "https://nominatim.openstreetmap.org/search"

    params = {
        "q": query,
        "format": "json",
        "addressdetails": 1,
        "limit": 6
    }

    headers = {
        "User-Agent": "NatureDiscovery/1.0"
    }

    try:

        response = requests.get(
            url,
            params=params,
            headers=headers,
            timeout=10
        )

        response.raise_for_status()

        results = response.json()

        suggestions = []

        for result in results:

            suggestions.append({

                "name":
                    result.get(
                        "name",
                        "Location"
                    ),

                "display_name":
                    result.get(
                        "display_name",
                        ""
                    ),

                "latitude":
                    float(result["lat"]),

                "longitude":
                    float(result["lon"])

            })

        return jsonify({
            "success": True,
            "suggestions": suggestions
        })

    except requests.RequestException as error:

        print("Suggestion error:", error)

        return jsonify({
            "success": False,
            "suggestions": []
        })


# =========================================================
# DISTANCE CALCULATION
# =========================================================

def calculate_distance(
    lat1,
    lon1,
    lat2,
    lon2
):

    earth_radius = 6371

    lat1 = math.radians(lat1)
    lat2 = math.radians(lat2)

    delta_lat = math.radians(
        lat2 - lat1
    )

    delta_lon = math.radians(
        lon2 - lon1
    )

    a = (
        math.sin(delta_lat / 2) ** 2
        +
        math.cos(lat1)
        *
        math.cos(lat2)
        *
        math.sin(delta_lon / 2) ** 2
    )

    c = 2 * math.atan2(
        math.sqrt(a),
        math.sqrt(1 - a)
    )

    return earth_radius * c


# =========================================================
# CATEGORY DETECTION
# =========================================================

def detect_category(tags):

    if not tags:
        return "Nature Place"

    leisure = tags.get(
        "leisure",
        ""
    ).lower()

    natural = tags.get(
        "natural",
        ""
    ).lower()

    tourism = tags.get(
        "tourism",
        ""
    ).lower()

    waterway = tags.get(
        "waterway",
        ""
    ).lower()

    landuse = tags.get(
        "landuse",
        ""
    ).lower()


    if natural in [
        "waterfall"
    ] or waterway == "waterfall":

        return "Waterfall"


    if natural in [
        "water",
        "lake"
    ] or leisure in [
        "water_park"
    ]:

        return "Lake / Water Body"


    if leisure in [
        "park",
        "garden",
        "nature_reserve"
    ]:

        return "Park"


    if tourism in [
        "viewpoint"
    ] or natural in [
        "peak",
        "cliff"
    ]:

        return "Viewpoint"


    if natural in [
        "wood",
        "forest"
    ] or landuse in [
        "forest"
    ]:

        return "Forest / Woodland"


    if natural:

        return natural.replace(
            "_",
            " "
        ).title()


    return "Nature Place"


# =========================================================
# OVERPASS SEARCH
# =========================================================

def query_overpass(
    latitude,
    longitude,
    radius
):

    radius_meters = int(
        radius * 1000
    )

    query = f"""
    [out:json][timeout:45];

    (
        nwr[
            leisure=park
        ](
            around:{radius_meters},
            {latitude},
            {longitude}
        );

        nwr[
            leisure=garden
        ](
            around:{radius_meters},
            {latitude},
            {longitude}
        );

        nwr[
            leisure=nature_reserve
        ](
            around:{radius_meters},
            {latitude},
            {longitude}
        );

        nwr[
            natural=water
        ](
            around:{radius_meters},
            {latitude},
            {longitude}
        );

        nwr[
            natural=wood
        ](
            around:{radius_meters},
            {latitude},
            {longitude}
        );

        nwr[
            natural=forest
        ](
            around:{radius_meters},
            {latitude},
            {longitude}
        );

        nwr[
            natural=waterfall
        ](
            around:{radius_meters},
            {latitude},
            {longitude}
        );

        nwr[
            tourism=viewpoint
        ](
            around:{radius_meters},
            {latitude},
            {longitude}
        );
    );

    out center tags;
    """

    overpass_servers = [

        "https://overpass-api.de/api/interpreter",

        "https://overpass.kumi.systems/api/interpreter",

        "https://overpass.private.coffee/api/interpreter"

    ]

    last_error = None

    for server in overpass_servers:

        try:

            response = requests.post(
                server,
                data=query,
                headers={
                    "User-Agent":
                        "NatureDiscovery/1.0"
                },
                timeout=55
            )

            response.raise_for_status()

            data = response.json()

            return data.get(
                "elements",
                []
            )

        except Exception as error:

            print(
                f"Overpass server failed: {server}"
            )

            print(error)

            last_error = error

            time.sleep(1)

    raise last_error


# =========================================================
# SEARCH NEARBY PLACES
# =========================================================

@app.route("/search", methods=["POST"])
def search():

    data = request.get_json(
        silent=True
    ) or {}

    try:

        latitude = float(
            data.get("latitude")
        )

        longitude = float(
            data.get("longitude")
        )

        radius = int(
            data.get(
                "radius",
                10
            )
        )

    except (
        TypeError,
        ValueError
    ):

        return jsonify({
            "success": False,
            "message": "Invalid location or radius."
        }), 400


    if radius not in [
        5,
        10,
        20,
        50
    ]:

        radius = 10


    try:

        elements = query_overpass(
            latitude,
            longitude,
            radius
        )

    except Exception as error:

        print(
            "All Overpass servers failed:",
            error
        )

        return jsonify({
            "success": False,
            "message":
                "Nearby places service is temporarily busy. Please try again."
        }), 503


    places = []

    seen_names = set()


    for element in elements:

        tags = element.get(
            "tags",
            {}
        )

        name = tags.get(
            "name"
        )


        if not name:

            continue


        name_key = name.lower().strip()


        if name_key in seen_names:

            continue


        seen_names.add(
            name_key
        )


        if (
            element.get("lat")
            is not None
            and
            element.get("lon")
            is not None
        ):

            place_lat = float(
                element["lat"]
            )

            place_lon = float(
                element["lon"]
            )

        elif element.get("center"):

            place_lat = float(
                element["center"]["lat"]
            )

            place_lon = float(
                element["center"]["lon"]
            )

        else:

            continue


        distance = calculate_distance(
            latitude,
            longitude,
            place_lat,
            place_lon
        )


        category = detect_category(
            tags
        )


        places.append({

            "name": name,

            "latitude":
                place_lat,

            "longitude":
                place_lon,

            "category":
                category,

            "distance":
                round(
                    distance,
                    2
                )

        })


    places.sort(
        key=lambda place:
        place["distance"]
    )


    return jsonify({

        "success": True,

        "count":
            len(places),

        "places":
            places

    })


# =========================================================
# RUN APPLICATION
# =========================================================

if __name__ == "__main__":

    app.run(
        host="0.0.0.0",
        port=int(os.environ.get("PORT", 5000)),
        debug=False
    )