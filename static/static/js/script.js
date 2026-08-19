console.log("Nature Discovery JS Loaded");


let map = null;
let userMarker = null;
let placeMarkers = [];
let allPlaces = [];
let selectedCategory = "all";

let suggestionTimer = null;
let suggestionRequest = null;
let currentSuggestions = [];
let selectedSuggestionIndex = -1;


/* ======================================
   FAVORITES
====================================== */

let favoritePlaces = JSON.parse(
    localStorage.getItem("natureDiscoveryFavorites") || "[]"
);


/* ======================================
   PAGE LOAD
====================================== */

document.addEventListener(
    "DOMContentLoaded",
    function () {

        /* ==============================
           CREATE MAP
        ============================== */

        map = L.map("map").setView(
            [22.7196, 75.8577],
            12
        );


        L.tileLayer(
            "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
            {
                attribution:
                    "&copy; OpenStreetMap contributors"
            }
        ).addTo(map);


        /* ==============================
           FIND PLACES
        ============================== */

        const findPlacesBtn =
            document.getElementById(
                "findPlacesBtn"
            );


        if (findPlacesBtn) {

            findPlacesBtn.addEventListener(
                "click",
                function () {

                    findNearbyPlaces();

                }
            );

        }


        /* ==============================
           LOCATION INPUT
        ============================== */

        const locationInput =
            document.getElementById(
                "locationInput"
            );


        const searchLocationBtn =
            document.getElementById(
                "searchLocationBtn"
            );


        if (searchLocationBtn) {

            searchLocationBtn.addEventListener(
                "click",
                function () {

                    hideSuggestions();

                    searchLocation();

                }
            );

        }


        if (locationInput) {

            /* ==========================
               ENTER SEARCH
            ========================== */

            locationInput.addEventListener(
                "keydown",
                function (event) {

                    if (
                        event.key === "Enter"
                    ) {

                        event.preventDefault();


                        if (
                            selectedSuggestionIndex >= 0 &&
                            currentSuggestions.length > 0
                        ) {

                            selectSuggestion(
                                selectedSuggestionIndex
                            );

                        } else {

                            hideSuggestions();

                            searchLocation();

                        }

                    }

                }
            );


            /* ==========================
               ARROW NAVIGATION
            ========================== */

            locationInput.addEventListener(
                "keydown",
                function (event) {

                    if (
                        event.key === "ArrowDown"
                    ) {

                        event.preventDefault();

                        moveSuggestion(1);

                    }


                    if (
                        event.key === "ArrowUp"
                    ) {

                        event.preventDefault();

                        moveSuggestion(-1);

                    }


                    if (
                        event.key === "Escape"
                    ) {

                        hideSuggestions();

                    }

                }
            );


            /* ==========================
               AUTOCOMPLETE
            ========================== */

            locationInput.addEventListener(
                "input",
                function () {

                    const query =
                        locationInput.value.trim();


                    clearTimeout(
                        suggestionTimer
                    );


                    selectedSuggestionIndex =
                        -1;


                    if (
                        query.length < 2
                    ) {

                        hideSuggestions();

                        return;

                    }


                    suggestionTimer =
                        setTimeout(
                            function () {

                                loadSuggestions(
                                    query
                                );

                            },
                            500
                        );

                }
            );

        }


        /* ==============================
           CLOSE SUGGESTIONS
        ============================== */

        document.addEventListener(
            "click",
            function (event) {

                const wrapper =
                    document.querySelector(
                        ".location-input-wrapper"
                    );


                if (
                    wrapper &&
                    !wrapper.contains(
                        event.target
                    )
                ) {

                    hideSuggestions();

                }

            }
        );


        /* ==============================
           CATEGORY FILTERS
        ============================== */

        const categoryButtons =
            document.querySelectorAll(
                ".category-filter"
            );


        categoryButtons.forEach(
            function (button) {

                button.addEventListener(
                    "click",
                    function () {

                        const category =
                            button.dataset.category;


                        selectedCategory =
                            category;


                        updateActiveCategory(
                            category
                        );


                        filterPlaces(
                            category
                        );

                    }
                );

            }
        );

    }
);


/* ======================================
   LOAD LOCATION SUGGESTIONS
====================================== */

function loadSuggestions(query) {

    const suggestionsBox =
        document.getElementById(
            "suggestions"
        );


    if (!suggestionsBox) {

        return;

    }


    if (suggestionRequest) {

        suggestionRequest.abort();

    }


    suggestionRequest =
        new AbortController();


    suggestionsBox.style.display =
        "block";


    suggestionsBox.innerHTML = `
        <div class="suggestion-loading">
            🔎 Searching locations...
        </div>
    `;


    fetch(
        "/suggest?q=" +
        encodeURIComponent(query),
        {
            method: "GET",

            signal:
                suggestionRequest.signal
        }
    )
    .then(
        function (response) {

            if (!response.ok) {

                throw new Error(
                    "Suggestion server error: " +
                    response.status
                );

            }

            return response.json();

        }
    )
    .then(
        function (data) {

            if (!data.success) {

                currentSuggestions = [];

                suggestionsBox.innerHTML = `
                    <div class="suggestion-empty">
                        No location suggestions found.
                    </div>
                `;

                return;

            }


            currentSuggestions =
                data.suggestions || [];


            renderSuggestions();

        }
    )
    .catch(
        function (error) {

            if (
                error.name ===
                "AbortError"
            ) {

                return;

            }


            console.error(
                "Suggestion Error:",
                error
            );


            currentSuggestions = [];


            suggestionsBox.innerHTML = `
                <div class="suggestion-empty">
                    Location suggestions unavailable.
                </div>
            `;

        }
    )
    .finally(
        function () {

            suggestionRequest =
                null;

        }
    );

}


/* ======================================
   RENDER SUGGESTIONS
====================================== */

function renderSuggestions() {

    const suggestionsBox =
        document.getElementById(
            "suggestions"
        );


    if (!suggestionsBox) {

        return;

    }


    if (
        currentSuggestions.length === 0
    ) {

        suggestionsBox.innerHTML = `
            <div class="suggestion-empty">
                No locations found.
            </div>
        `;

        return;

    }


    suggestionsBox.innerHTML = "";


    currentSuggestions.forEach(
        function (suggestion, index) {

            const item =
                document.createElement(
                    "div"
                );


            item.className =
                "suggestion-item";


            item.dataset.index =
                index;


            item.innerHTML = `

                <div class="suggestion-name">

                    📍

                    ${escapeHtml(
                        suggestion.name ||
                        "Location"
                    )}

                </div>


                <div class="suggestion-address">

                    ${escapeHtml(
                        suggestion.display_name ||
                        ""
                    )}

                </div>

            `;


            item.addEventListener(
                "mousedown",
                function (event) {

                    event.preventDefault();

                    selectSuggestion(
                        index
                    );

                }
            );


            suggestionsBox.appendChild(
                item
            );

        }
    );

}


/* ======================================
   MOVE SUGGESTION
====================================== */

function moveSuggestion(direction) {

    if (
        currentSuggestions.length === 0
    ) {

        return;

    }


    selectedSuggestionIndex +=
        direction;


    if (
        selectedSuggestionIndex < 0
    ) {

        selectedSuggestionIndex =
            currentSuggestions.length - 1;

    }


    if (
        selectedSuggestionIndex >=
        currentSuggestions.length
    ) {

        selectedSuggestionIndex = 0;

    }


    const items =
        document.querySelectorAll(
            ".suggestion-item"
        );


    items.forEach(
        function (item, index) {

            if (
                index ===
                selectedSuggestionIndex
            ) {

                item.style.background =
                    "#e8f4ec";


                item.scrollIntoView({
                    block: "nearest"
                });

            } else {

                item.style.background =
                    "white";

            }

        }
    );

}


/* ======================================
   SELECT SUGGESTION
====================================== */

function selectSuggestion(index) {

    const suggestion =
        currentSuggestions[index];


    if (!suggestion) {

        return;

    }


    const input =
        document.getElementById(
            "locationInput"
        );


    if (input) {

        input.value =
            suggestion.display_name ||
            suggestion.name;

    }


    hideSuggestions();


    selectedSuggestionIndex = -1;


    saveLocation(
        suggestion.latitude,
        suggestion.longitude,
        suggestion.display_name ||
        suggestion.name
    );

}


/* ======================================
   HIDE SUGGESTIONS
====================================== */

function hideSuggestions() {

    const suggestionsBox =
        document.getElementById(
            "suggestions"
        );


    if (suggestionsBox) {

        suggestionsBox.style.display =
            "none";

    }


    selectedSuggestionIndex = -1;

}


/* ======================================
   SAVE LOCATION
====================================== */

function saveLocation(
    latitude,
    longitude,
    name
) {

    latitude =
        parseFloat(latitude);


    longitude =
        parseFloat(longitude);


    if (
        Number.isNaN(latitude) ||
        Number.isNaN(longitude)
    ) {

        return;

    }


    localStorage.setItem(
        "latitude",
        latitude
    );


    localStorage.setItem(
        "longitude",
        longitude
    );


    if (map) {

        map.setView(
            [
                latitude,
                longitude
            ],
            15
        );

    }


    if (userMarker) {

        map.removeLayer(
            userMarker
        );

    }


    userMarker =
        L.marker(
            [
                latitude,
                longitude
            ]
        )
        .addTo(map);


    userMarker.bindPopup(
        "📍 " +
        escapeHtml(name)
    ).openPopup();

}


/* ======================================
   SEARCH LOCATION
====================================== */

function searchLocation() {

    const input =
        document.getElementById(
            "locationInput"
        );


    const button =
        document.getElementById(
            "searchLocationBtn"
        );


    if (!input) {

        return;

    }


    const locationName =
        input.value.trim();


    if (!locationName) {

        alert(
            "Please enter a location."
        );

        return;

    }


    console.log(
        "Searching location:",
        locationName
    );


    if (button) {

        button.disabled = true;

        button.innerText =
            "🔎 Searching...";

    }


    input.disabled = true;


    const controller =
        new AbortController();


    const timeout =
        setTimeout(
            function () {

                controller.abort();

            },
            15000
        );


    fetch(
        "/geocode",
        {
            method: "POST",

            headers: {
                "Content-Type":
                    "application/json"
            },

            body: JSON.stringify({
                location:
                    locationName
            }),

            signal:
                controller.signal
        }
    )
    .then(
        function (response) {

            if (!response.ok) {

                throw new Error(
                    "Location search failed: " +
                    response.status
                );

            }


            return response.json();

        }
    )
    .then(
        function (data) {

            console.log(
                "Location Result:",
                data
            );


            if (!data.success) {

                alert(
                    data.message ||
                    "Location not found."
                );

                return;

            }


            saveLocation(
                data.latitude,
                data.longitude,
                data.name
            );


            input.value =
                data.name ||
                locationName;


            hideSuggestions();

        }
    )
    .catch(
        function (error) {

            console.error(
                "Location Search Error:",
                error
            );


            if (
                error.name ===
                "AbortError"
            ) {

                alert(
                    "Location search timed out. Please try again."
                );

            } else {

                alert(
                    "Unable to search location. Please try again."
                );

            }

        }
    )
    .finally(
        function () {

            clearTimeout(
                timeout
            );


            input.disabled =
                false;


            if (button) {

                button.disabled =
                    false;


                button.innerText =
                    "🔍 Search";

            }

        }
    );

}


/* ======================================
   USE MY LOCATION
====================================== */

function getLocation() {

    if (
        !navigator.geolocation
    ) {

        alert(
            "Your browser does not support location."
        );

        return;

    }


    const button =
        document.getElementById(
            "useLocationBtn"
        );


    if (button) {

        button.disabled = true;

        button.innerText =
            "📍 Getting Location...";

    }


    navigator.geolocation.getCurrentPosition(

        function (position) {

            const latitude =
                position.coords.latitude;


            const longitude =
                position.coords.longitude;


            saveLocation(
                latitude,
                longitude,
                "Your Current Location"
            );


            fetch(
                "/location",
                {
                    method: "POST",

                    headers: {
                        "Content-Type":
                            "application/json"
                    },

                    body: JSON.stringify({

                        latitude:
                            latitude,

                        longitude:
                            longitude

                    })

                }
            )
            .then(
                function (response) {

                    return response.json();

                }
            )
            .catch(
                function (error) {

                    console.error(
                        "Location Error:",
                        error
                    );

                }
            )
            .finally(
                function () {

                    if (button) {

                        button.disabled =
                            false;

                        button.innerText =
                            "📍 Use My Location";

                    }

                }
            );

        },


        function (error) {

            console.error(
                "Geolocation Error:",
                error
            );


            alert(
                "Unable to get your location."
            );


            if (button) {

                button.disabled =
                    false;

                button.innerText =
                    "📍 Use My Location";

            }

        },


        {
            enableHighAccuracy: true,
            timeout: 10000,
            maximumAge: 60000
        }

    );

}


/* ======================================
   FIND NEARBY PLACES
====================================== */

function findNearbyPlaces() {

    const findPlacesBtn =
        document.getElementById(
            "findPlacesBtn"
        );


    const radiusElement =
        document.querySelector(
            'input[name="radius"]:checked'
        );


    if (!radiusElement) {

        alert(
            "Please select a radius."
        );

        return;

    }


    const latitude =
        localStorage.getItem(
            "latitude"
        );


    const longitude =
        localStorage.getItem(
            "longitude"
        );


    if (
        !latitude ||
        !longitude
    ) {

        alert(
            "Please use your location or search a location first."
        );

        return;

    }


    const radius =
        radiusElement.value;


    findPlacesBtn.disabled =
        true;


    findPlacesBtn.innerText =
        "🔎 Searching...";


    const controller =
        new AbortController();


    const timeout =
        setTimeout(
            function () {

                controller.abort();

            },
            60000
        );


    fetch(
        "/search",
        {
            method: "POST",

            headers: {
                "Content-Type":
                    "application/json"
            },

            body: JSON.stringify({

                latitude:
                    parseFloat(latitude),

                longitude:
                    parseFloat(longitude),

                radius:
                    parseInt(radius)

            }),

            signal:
                controller.signal
        }
    )
    .then(
        function (response) {

            if (!response.ok) {

                throw new Error(
                    "Server Error: " +
                    response.status
                );

            }


            return response.json();

        }
    )
    .then(
        function (data) {

            console.log(
                "Search Response:",
                data
            );


            if (!data.success) {

                alert(
                    data.message ||
                    "Unable to find places."
                );

                return;

            }


            allPlaces =
                data.places || [];


            selectedCategory =
                "all";


            updateActiveCategory(
                "all"
            );


            clearPlaceMarkers();


            showPlacesOnMap(
                allPlaces
            );


            showPlaceCards(
                allPlaces
            );


            map.setView(
                [
                    parseFloat(latitude),
                    parseFloat(longitude)
                ],
                13
            );


            if (
                allPlaces.length === 0
            ) {

                alert(
                    "No nature places found."
                );

            }

        }
    )
    .catch(
        function (error) {

            console.error(
                "Search Error:",
                error
            );


            if (
                error.name ===
                "AbortError"
            ) {

                alert(
                    "Nearby places search timed out. Please try a smaller radius or try again."
                );

            } else {

                alert(
                    "Unable to search nearby places."
                );

            }

        }
    )
    .finally(
        function () {

            clearTimeout(
                timeout
            );


            findPlacesBtn.disabled =
                false;


            findPlacesBtn.innerText =
                "🔎 Find Nearby Places";

        }
    );

}


/* ======================================
   FILTER PLACES
====================================== */

function filterPlaces(category) {

    let filteredPlaces;


    if (
        category === "all"
    ) {

        filteredPlaces =
            allPlaces;

    } else {

        filteredPlaces =
            allPlaces.filter(
                function (place) {

                    return (
                        place.category ===
                        category
                    );

                }
            );

    }


    clearPlaceMarkers();


    showPlacesOnMap(
        filteredPlaces
    );


    showPlaceCards(
        filteredPlaces
    );

}


/* ======================================
   UPDATE ACTIVE CATEGORY
====================================== */

function updateActiveCategory(
    category
) {

    const buttons =
        document.querySelectorAll(
            ".category-filter"
        );


    buttons.forEach(
        function (button) {

            if (
                button.dataset.category ===
                category
            ) {

                button.classList.add(
                    "active"
                );

            } else {

                button.classList.remove(
                    "active"
                );

            }

        }
    );

}


/* ======================================
   SHOW PLACES ON MAP
====================================== */

function showPlacesOnMap(
    places
) {

    places.forEach(
        function (place) {

            if (
                place.latitude === null ||
                place.longitude === null
            ) {

                return;

            }


            const lat =
                parseFloat(
                    place.latitude
                );


            const lon =
                parseFloat(
                    place.longitude
                );


            if (
                Number.isNaN(lat) ||
                Number.isNaN(lon)
            ) {

                return;

            }


            const marker =
                L.marker(
                    [
                        lat,
                        lon
                    ]
                )
                .addTo(map);


            marker.bindPopup(`

                <div>

                    <h3>
                        🌿
                        ${escapeHtml(
                            place.name
                        )}
                    </h3>

                    <p>

                        <strong>
                            Category:
                        </strong>

                        ${escapeHtml(
                            place.category
                        )}

                    </p>

                    <p>

                        <strong>
                            Distance:
                        </strong>

                        ${place.distance}
                        KM

                    </p>

                    <div style="
                        margin-top:10px;
                        display:flex;
                        gap:6px;
                        flex-wrap:wrap;
                    ">

                        <button
                            onclick='viewPlaceOnMap(${JSON.stringify(place).replace(/'/g, "&#039;")})'
                            style="
                                padding:7px 10px;
                                font-size:12px;
                            "
                        >
                            📍 View
                        </button>

                        <button
                            onclick='getDirections(${JSON.stringify(place).replace(/'/g, "&#039;")})'
                            style="
                                padding:7px 10px;
                                font-size:12px;
                            "
                        >
                            🧭 Directions
                        </button>

                    </div>

                </div>

            `);


            placeMarkers.push(
                marker
            );

        }
    );

}


/* ======================================
   SHOW PLACE CARDS
====================================== */

function showPlaceCards(
    places
) {

    const container =
        document.getElementById(
            "placesContainer"
        );


    const resultsCount =
        document.getElementById(
            "resultsCount"
        );


    if (!container) {

        return;

    }


    container.innerHTML = "";


    if (resultsCount) {

        resultsCount.innerText =
            places.length +
            " nature places found";

    }


    if (
        places.length === 0
    ) {

        container.innerHTML = `

            <div class="no-results">

                🌿 No places found
                in this category.

            </div>

        `;

        return;

    }


    places.forEach(
        function (place) {

            const card =
                document.createElement(
                    "div"
                );


            card.className =
                "place-card";


            const isFavorite =
                isPlaceFavorite(place);


            card.innerHTML = `

                <div class="place-icon">

                    ${getCategoryIcon(
                        place.category
                    )}

                </div>


                <div class="place-info">

                    <h3>

                        ${escapeHtml(
                            place.name
                        )}

                    </h3>


                    <p>

                        <strong>
                            Category:
                        </strong>

                        ${escapeHtml(
                            place.category
                        )}

                    </p>


                    <p>

                        <strong>
                            Distance:
                        </strong>

                        ${place.distance}
                        KM

                    </p>


                    <div style="
                        display:flex;
                        flex-wrap:wrap;
                        gap:8px;
                        margin-top:12px;
                    ">

                        <button
                            class="view-map-btn"
                            type="button"
                        >
                            📍 View on Map
                        </button>


                        <button
                            class="direction-btn"
                            type="button"
                        >
                            🧭 Directions
                        </button>


                        <button
                            class="favorite-btn"
                            type="button"
                        >
                            ${isFavorite ? "❤️ Saved" : "🤍 Favorite"}
                        </button>


                        <button
                            class="share-btn"
                            type="button"
                        >
                            🔗 Share
                        </button>

                    </div>

                </div>

            `;


            /* ==========================
               VIEW ON MAP
            ========================== */

            const viewButton =
                card.querySelector(
                    ".view-map-btn"
                );


            viewButton.addEventListener(
                "click",
                function () {

                    viewPlaceOnMap(
                        place
                    );

                }
            );


            /* ==========================
               DIRECTIONS
            ========================== */

            const directionButton =
                card.querySelector(
                    ".direction-btn"
                );


            directionButton.addEventListener(
                "click",
                function () {

                    getDirections(
                        place
                    );

                }
            );


            /* ==========================
               FAVORITE
            ========================== */

            const favoriteButton =
                card.querySelector(
                    ".favorite-btn"
                );


            favoriteButton.addEventListener(
                "click",
                function () {

                    toggleFavorite(
                        place
                    );


                    const saved =
                        isPlaceFavorite(
                            place
                        );


                    favoriteButton.innerText =
                        saved
                            ? "❤️ Saved"
                            : "🤍 Favorite";

                }
            );


            /* ==========================
               SHARE
            ========================== */

            const shareButton =
                card.querySelector(
                    ".share-btn"
                );


            shareButton.addEventListener(
                "click",
                function () {

                    sharePlace(
                        place
                    );

                }
            );


            container.appendChild(
                card
            );

        }
    );

}


/* ======================================
   VIEW PLACE ON MAP
====================================== */

function viewPlaceOnMap(place) {

    const lat =
        parseFloat(
            place.latitude
        );


    const lon =
        parseFloat(
            place.longitude
        );


    if (
        Number.isNaN(lat) ||
        Number.isNaN(lon)
    ) {

        alert(
            "Map location is not available for this place."
        );

        return;

    }


    map.setView(
        [
            lat,
            lon
        ],
        16
    );


    const matchingMarker =
        placeMarkers.find(
            function (marker) {

                const position =
                    marker.getLatLng();


                return (

                    Math.abs(
                        position.lat -
                        lat
                    ) < 0.00001

                    &&

                    Math.abs(
                        position.lng -
                        lon
                    ) < 0.00001

                );

            }
        );


    if (
        matchingMarker
    ) {

        matchingMarker.openPopup();

    }

}


/* ======================================
   FEATURE 1
   GET DIRECTIONS
====================================== */

function getDirections(place) {

    const lat =
        parseFloat(
            place.latitude
        );


    const lon =
        parseFloat(
            place.longitude
        );


    if (
        Number.isNaN(lat) ||
        Number.isNaN(lon)
    ) {

        alert(
            "Directions are not available for this place."
        );

        return;

    }


    const userLat =
        localStorage.getItem(
            "latitude"
        );


    const userLon =
        localStorage.getItem(
            "longitude"
        );


    let url;


    if (
        userLat &&
        userLon
    ) {

        url =
            "https://www.google.com/maps/dir/?api=1" +
            "&origin=" +
            encodeURIComponent(
                userLat + "," + userLon
            ) +
            "&destination=" +
            encodeURIComponent(
                lat + "," + lon
            ) +
            "&travelmode=driving";

    } else {

        url =
            "https://www.google.com/maps/search/?api=1&query=" +
            encodeURIComponent(
                lat + "," + lon
            );

    }


    window.open(
        url,
        "_blank"
    );

}


/* ======================================
   FEATURE 2
   FAVORITES
====================================== */

function getPlaceId(place) {

    if (
        place.id !== undefined &&
        place.id !== null
    ) {

        return String(
            place.id
        );

    }


    return (

        String(
            place.name || "place"
        )
        .toLowerCase()
        .replace(
            /\s+/g,
            "-"
        )

        +

        "_"

        +

        String(
            place.latitude
        )

        +

        "_"

        +

        String(
            place.longitude
        )

    );

}


function isPlaceFavorite(place) {

    const id =
        getPlaceId(
            place
        );


    return favoritePlaces.some(
        function (favorite) {

            return (
                favorite.id === id
            );

        }
    );

}


function toggleFavorite(place) {

    const id =
        getPlaceId(
            place
        );


    const existingIndex =
        favoritePlaces.findIndex(
            function (favorite) {

                return (
                    favorite.id === id
                );

            }
        );


    if (
        existingIndex >= 0
    ) {

        favoritePlaces.splice(
            existingIndex,
            1
        );


        showToast(
            "Removed from Favorites"
        );

    } else {

        favoritePlaces.push({

            id:
                id,

            name:
                place.name,

            category:
                place.category,

            distance:
                place.distance,

            latitude:
                place.latitude,

            longitude:
                place.longitude

        });


        showToast(
            "❤️ Added to Favorites"
        );

    }


    localStorage.setItem(
        "natureDiscoveryFavorites",
        JSON.stringify(
            favoritePlaces
        )
    );

}


/* ======================================
   SHOW FAVORITES
====================================== */

function showFavorites() {

    if (
        favoritePlaces.length === 0
    ) {

        alert(
            "No favorite places saved yet."
        );

        return;

    }


    selectedCategory =
        "favorites";


    clearPlaceMarkers();


    showPlacesOnMap(
        favoritePlaces
    );


    showPlaceCards(
        favoritePlaces
    );


    const resultsCount =
        document.getElementById(
            "resultsCount"
        );


    if (resultsCount) {

        resultsCount.innerText =
            favoritePlaces.length +
            " favorite places ❤️";

    }


    showToast(
        "Showing your favorite places"
    );

}


/* ======================================
   FEATURE 3
   SHARE PLACE
====================================== */

function sharePlace(place) {

    const name =
        place.name ||
        "Nature Place";


    const lat =
        parseFloat(
            place.latitude
        );


    const lon =
        parseFloat(
            place.longitude
        );


    const shareUrl =
        "https://www.google.com/maps/search/?api=1&query=" +
        encodeURIComponent(
            lat + "," + lon
        );


    const shareData = {

        title:
            "Nature Discovery - " +
            name,

        text:
            "Check out " +
            name +
            " on Nature Discovery 🌿",

        url:
            shareUrl

    };


    if (
        navigator.share
    ) {

        navigator.share(
            shareData
        )
        .then(
            function () {

                showToast(
                    "Place shared successfully"
                );

            }
        )
        .catch(
            function (error) {

                if (
                    error.name !==
                    "AbortError"
                ) {

                    copyShareLink(
                        shareUrl
                    );

                }

            }
        );

    } else {

        copyShareLink(
            shareUrl
        );

    }

}


/* ======================================
   COPY SHARE LINK
====================================== */

function copyShareLink(url) {

    if (
        navigator.clipboard
    ) {

        navigator.clipboard.writeText(
            url
        )
        .then(
            function () {

                showToast(
                    "🔗 Map link copied!"
                );

            }
        )
        .catch(
            function () {

                fallbackCopy(
                    url
                );

            }
        );

    } else {

        fallbackCopy(
            url
        );

    }

}


/* ======================================
   FALLBACK COPY
====================================== */

function fallbackCopy(text) {

    const textarea =
        document.createElement(
            "textarea"
        );


    textarea.value =
        text;


    document.body.appendChild(
        textarea
    );


    textarea.select();


    try {

        document.execCommand(
            "copy"
        );


        showToast(
            "🔗 Map link copied!"
        );

    } catch (error) {

        alert(
            "Unable to copy link."
        );

    }


    document.body.removeChild(
        textarea
    );

}


/* ======================================
   TOAST MESSAGE
====================================== */

function showToast(message) {

    let toast =
        document.getElementById(
            "natureToast"
        );


    if (!toast) {

        toast =
            document.createElement(
                "div"
            );


        toast.id =
            "natureToast";


        toast.style.position =
            "fixed";


        toast.style.bottom =
            "25px";


        toast.style.right =
            "25px";


        toast.style.zIndex =
            "99999";


        toast.style.padding =
            "14px 20px";


        toast.style.borderRadius =
            "14px";


        toast.style.background =
            "rgba(20, 88, 54, 0.95)";


        toast.style.color =
            "white";


        toast.style.fontWeight =
            "700";


        toast.style.boxShadow =
            "0 10px 30px rgba(0,0,0,0.2)";


        toast.style.transition =
            "0.3s ease";


        document.body.appendChild(
            toast
        );

    }


    toast.innerText =
        message;


    toast.style.opacity =
        "1";


    clearTimeout(
        toast._timer
    );


    toast._timer =
        setTimeout(
            function () {

                toast.style.opacity =
                    "0";

            },
            2200
        );

}


/* ======================================
   CLEAR MARKERS
====================================== */

function clearPlaceMarkers() {

    placeMarkers.forEach(
        function (marker) {

            map.removeLayer(
                marker
            );

        }
    );


    placeMarkers = [];

}


/* ======================================
   CATEGORY ICON
====================================== */

function getCategoryIcon(
    category
) {

    if (
        category === "Park"
    ) {

        return "🌳";

    }


    if (
        category ===
        "Lake / Water Body"
    ) {

        return "🏞️";

    }


    if (
        category === "Waterfall"
    ) {

        return "💧";

    }


    if (
        category === "Viewpoint"
    ) {

        return "⛰️";

    }


    if (
        category ===
        "Forest / Woodland"
    ) {

        return "🦌";

    }


    return "🌿";

}


/* ======================================
   ESCAPE HTML
====================================== */

function escapeHtml(
    value
) {

    if (
        value === null ||
        value === undefined
    ) {

        return "";

    }


    return String(value)

        .replace(
            /&/g,
            "&amp;"
        )

        .replace(
            /</g,
            "&lt;"
        )

        .replace(
            />/g,
            "&gt;"
        )

        .replace(
            /"/g,
            "&quot;"
        )

        .replace(
            /'/g,
            "&#039;"
        );

}
