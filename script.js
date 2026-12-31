// ---------- 1. DATA ----------
// Load saved data. If nothing is saved, start empty.
let foods = loadData("foods", []);
let profile = loadData("profile", null);

function loadData(key, emptyValue) {
  try {
    return JSON.parse(localStorage.getItem(key)) || emptyValue;
  } catch (error) {
    return emptyValue; // saved data was broken
  }
}

function saveData() {
  localStorage.setItem("foods", JSON.stringify(foods));
  localStorage.setItem("profile", JSON.stringify(profile));
}

// Shortcut to get an element by its id
function get(id) {
  return document.getElementById(id);
}

function showMessage(text, isError) {
  get("message").textContent = text;
  get("message").className = isError ? "error" : "";
}

// ---------- 2. PROFILE ----------
get("profileForm").addEventListener("submit", function (event) {
  event.preventDefault(); // stop page reload

  const name = get("userName").value.trim();
  if (name === "") {
    showMessage("Please enter your name.", true);
    return;
  }

  profile = { name: name, phone: get("userPhone").value, role: get("userRole").value };
  saveData();
  showProfile();
  render();
  showMessage("Profile saved.");
});

function showProfile() {
  if (profile) {
    get("userName").value = profile.name;
    get("userPhone").value = profile.phone;
    get("userRole").value = profile.role;
    get("profileText").textContent = "Logged in as " + profile.name + " (" + profile.role + ")";
  }

  // Only providers can add food
  const isProvider = profile && profile.role === "Provider";
  get("addSection").classList.toggle("hidden", !isProvider);
}

// ---------- 3. ADD FOOD ----------
get("foodForm").addEventListener("submit", function (event) {
  event.preventDefault();

  const name = get("foodName").value.trim();
  const location = get("foodLocation").value.trim();
  const quantity = Number(get("foodQuantity").value);
  const deadline = get("foodDeadline").value;

  if (name === "" || location === "") {
    showMessage("Food name and location cannot be empty.", true);
    return;
  }
  if (new Date(deadline) <= new Date()) {
    showMessage("Collection time must be in the future.", true);
    return;
  }

  foods.push({
    id: Date.now(),
    name: name,
    category: get("foodCategory").value,
    quantity: quantity, // portions still free
    location: location,
    deadline: deadline,
    providerName: profile.name,
    providerPhone: profile.phone,
    reservations: []
  });

  saveData();
  render();
  get("foodForm").reset();
  showMessage("Food added.");
});

// ---------- 4. STATUS ----------
// Status is worked out from the data, so it is never out of date.
function getStatus(food) {
  const allCollected = food.reservations.every(function (r) { return r.collected; });

  if (food.quantity === 0 && allCollected) return "Collected";
  if (new Date(food.deadline) <= new Date()) return "Expired";
  if (food.quantity === 0) return "Reserved";
  return "Available";
}

// ---------- 5. ACTIONS ----------
function reserveFood(food, portions) {
  if (!profile || profile.role !== "Recipient") {
    showMessage("Save a Recipient profile first.", true);
    return;
  }
  if (getStatus(food) !== "Available") {
    showMessage("This food is no longer available.", true);
    render();
    return;
  }
  if (!Number.isInteger(portions) || portions < 1 || portions > food.quantity) {
    showMessage("Enter a number from 1 to " + food.quantity + ".", true);
    return;
  }

  food.quantity = food.quantity - portions;
  food.reservations.push({
    name: profile.name,
    phone: profile.phone,
    portions: portions,
    collected: false
  });

  saveData();
  render();
  showMessage("Reserved " + portions + " portion(s) of " + food.name + ".");
}

function markCollected(food, reservation) {
  if (getStatus(food) === "Expired") {
    showMessage("This food has expired.", true);
    render();
    return;
  }
  reservation.collected = true;
  saveData();
  render();
  showMessage("Marked as collected.");
}

function deleteFood(id) {
  if (!confirm("Delete this listing?")) return;

  // keep every food except the one with this id
  foods = foods.filter(function (food) { return food.id !== id; });
  saveData();
  render();
  showMessage("Listing deleted.");
}

// ---------- 6. SHOW ON SCREEN ----------
// Makes an element with text. textContent keeps user input safe.
function makeElement(tag, text) {
  const element = document.createElement(tag);
  element.textContent = text;
  return element;
}

function createCard(food) {
  const status = getStatus(food);
  const card = document.createElement("div");
  card.className = "card " + status;

  card.appendChild(makeElement("h3", food.name));
  card.appendChild(makeElement("p", "Status: " + status));
  card.appendChild(makeElement("p", "Category: " + food.category));
  card.appendChild(makeElement("p", "Portions left: " + food.quantity));
  card.appendChild(makeElement("p", "Pickup: " + food.location));
  card.appendChild(makeElement("p", "Collect before: " + new Date(food.deadline).toLocaleString()));
  card.appendChild(makeElement("p", "Provider: " + food.providerName));

  const isOwner = profile && profile.role === "Provider" && profile.phone === food.providerPhone;
  const isRecipient = profile && profile.role === "Recipient";

  // Recipients can reserve available food
  if (isRecipient && status === "Available") {
    const input = document.createElement("input");
    input.type = "number";
    input.min = 1;
    input.max = food.quantity;
    input.value = 1;

    const button = makeElement("button", "Reserve");
    button.addEventListener("click", function () {
      reserveFood(food, Number(input.value));
    });

    card.appendChild(input);
    card.appendChild(button);
  }

  // Show reservations: owner sees all, recipient sees only their own
  food.reservations.forEach(function (reservation) {
    const isMine = isRecipient && profile.phone === reservation.phone;
    if (!isOwner && !isMine) return;

    let text = reservation.name + ": " + reservation.portions + " portion(s)";
    if (isOwner) text += ", phone " + reservation.phone;
    if (isMine) text += ", call provider on " + food.providerPhone;
    text += reservation.collected ? " - collected" : " - not collected";

    const row = makeElement("p", text);
    row.className = "reservation";
    card.appendChild(row);

    // The provider confirms the pickup
    if (isOwner && !reservation.collected && status !== "Expired") {
      const button = makeElement("button", "Mark collected");
      button.addEventListener("click", function () {
        markCollected(food, reservation);
      });
      card.appendChild(button);
    }
  });

  if (isOwner) {
    const button = makeElement("button", "Delete listing");
    button.className = "delete";
    button.addEventListener("click", function () {
      deleteFood(food.id);
    });
    card.appendChild(button);
  }

  return card;
}

function render() {
  const search = get("searchInput").value.toLowerCase().trim();
  const category = get("categoryFilter").value;
  const status = get("statusFilter").value;

  const shown = foods.filter(function (food) {
    const text = (food.name + " " + food.location).toLowerCase();
    return text.includes(search) &&
      (category === "All" || food.category === category) &&
      (status === "All" || getStatus(food) === status);
  });

  const list = get("foodList");
  list.innerHTML = ""; // clear old cards

  if (shown.length === 0) {
    list.appendChild(makeElement("p", "No food listings found."));
  }
  shown.forEach(function (food) {
    list.appendChild(createCard(food));
  });

  showStats();
}

// ---------- 7. STATISTICS ----------
function showStats() {
  let available = 0;
  let reserved = 0;
  let collected = 0;
  let expired = 0;

  foods.forEach(function (food) {
    const status = getStatus(food);
    if (status === "Available") available += food.quantity;
    if (status === "Expired") expired += 1;

    food.reservations.forEach(function (r) {
      if (r.collected) collected += r.portions;
      else if (status !== "Expired") reserved += r.portions;
    });
  });

  get("totalCount").textContent = foods.length;
  get("availableCount").textContent = available;
  get("reservedCount").textContent = reserved;
  get("collectedCount").textContent = collected;
  get("expiredCount").textContent = expired;
}

// ---------- 8. START THE APP ----------
get("searchInput").addEventListener("input", render);
get("categoryFilter").addEventListener("change", render);
get("statusFilter").addEventListener("change", render);

showProfile();
render();

// Check for expired food every 30 seconds
setInterval(function () {
  // do not redraw while the user is typing inside a card
  if (!get("foodList").contains(document.activeElement)) {
    render();
  }
}, 30000);
