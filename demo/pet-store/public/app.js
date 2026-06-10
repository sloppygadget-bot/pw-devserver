const PET_API = 'http://pet.store/api/pets';

const loginPanel = document.getElementById('loginPanel');
const workspace = document.getElementById('workspace');
const loginForm = document.getElementById('loginForm');
const loginError = document.getElementById('loginError');
const sessionUser = document.getElementById('sessionUser');
const petForm = document.getElementById('petForm');
const petRows = document.getElementById('petRows');
const petCount = document.getElementById('petCount');
const cancelEdit = document.getElementById('cancelEdit');
const savePet = document.getElementById('savePet');

let token = '';

async function api(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      ...(options.body ? { 'content-type': 'application/json' } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {})
    }
  });

  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error || `Request failed with ${response.status}`);
  }

  if (response.status === 204) {
    return null;
  }
  return response.json();
}

async function loadPets() {
  const pets = await api(PET_API);
  petRows.innerHTML = '';
  pets.forEach((pet) => {
    const row = document.createElement('tr');
    row.dataset.petId = pet.id;
    row.innerHTML = `
      <td>${pet.name}</td>
      <td>${pet.species}</td>
      <td>${pet.status}</td>
      <td>
        <button type="button" class="secondary" data-action="edit">Edit</button>
        <button type="button" class="secondary" data-action="delete">Delete</button>
      </td>
    `;
    petRows.appendChild(row);
  });
  petCount.textContent = `${pets.length} pets`;
}

function resetForm() {
  document.getElementById('petId').value = '';
  document.getElementById('petName').value = '';
  document.getElementById('petSpecies').value = '';
  document.getElementById('petStatus').value = 'available';
  savePet.textContent = 'Add pet';
  cancelEdit.classList.add('hidden');
}

loginForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  loginError.textContent = '';

  try {
    const result = await api('/api/login', {
      method: 'POST',
      body: JSON.stringify({
        username: document.getElementById('username').value,
        password: document.getElementById('password').value
      })
    });
    token = result.token;
    sessionUser.textContent = result.user.displayName;
    loginPanel.classList.add('hidden');
    workspace.classList.remove('hidden');
    await loadPets();
  } catch (error) {
    loginError.textContent = error.message;
  }
});

petForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const id = document.getElementById('petId').value;
  const payload = {
    name: document.getElementById('petName').value,
    species: document.getElementById('petSpecies').value,
    status: document.getElementById('petStatus').value
  };

  if (id) {
    await api(`${PET_API}/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    });
  } else {
    await api(PET_API, {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  }

  resetForm();
  await loadPets();
});

petRows.addEventListener('click', async (event) => {
  const button = event.target.closest('button');
  if (!button) {
    return;
  }

  const row = button.closest('tr');
  const id = row.dataset.petId;
  if (button.dataset.action === 'edit') {
    document.getElementById('petId').value = id;
    document.getElementById('petName').value = row.children[0].textContent;
    document.getElementById('petSpecies').value = row.children[1].textContent;
    document.getElementById('petStatus').value = row.children[2].textContent;
    savePet.textContent = 'Update pet';
    cancelEdit.classList.remove('hidden');
    return;
  }

  await api(`${PET_API}/${id}`, { method: 'DELETE' });
  await loadPets();
});

document.getElementById('refreshPets').addEventListener('click', loadPets);
cancelEdit.addEventListener('click', resetForm);
