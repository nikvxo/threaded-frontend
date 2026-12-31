// src/pages/OutfitsPage.jsx
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiRequest } from '../lib/api.js';
import { useAuth } from '../hooks/useAuth.js';
import './OutfitsPage.css';
import ImageModal from '../components/ImageModal.jsx';

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const VALID_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/gif'];

function validateImageFile(file) {
  if (!VALID_IMAGE_TYPES.includes(file.type)) {
    return 'Use a PNG, JPEG, or GIF image.';
  }
  if (file.size > MAX_IMAGE_SIZE) {
    return 'Images must be 5 MB or smaller.';
  }

  return null;
}

function validateOutfitForm({ title, selectedFile, wornOn, requireImage = true }) {
  if (!title.trim()) return 'A title is required.';
  if (!selectedFile && requireImage) return 'An outfit image is required.';
  if (selectedFile) {
    const imageError = validateImageFile(selectedFile);
    if (imageError) return imageError;
  }
  if (wornOn && wornOn > getLocalDateValue(new Date())) {
    return 'The date worn cannot be in the future.';
  }

  return null;
}

function getLocalDateValue(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

async function removeUnattachedUpload(imageUrl, token) {
  if (!imageUrl) return;

  try {
    await apiRequest('/api/upload', {
      method: 'DELETE',
      token,
      body: { imageUrl },
    });
  } catch (error) {
    console.error('Failed to clean up an unused uploaded image', error);
  }
}

function OutfitsPage() {
  const { user, token, logout } = useAuth();
  const navigate = useNavigate();

  const [outfits, setOutfits] = useState([]);
  const [title, setTitle] = useState('');
  const [itemsInput, setItemsInput] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [wornOn, setWornOn] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [dateSearch, setDateSearch] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [categories, setCategories] = useState([]);
  const [itemCategoryId, setItemCategoryId] = useState('');

  const [editingId, setEditingId] = useState(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [editingItemsInput, setEditingItemsInput] = useState('');
  const [editingImageUrl, setEditingImageUrl] = useState('');
  const [editingSelectedFile, setEditingSelectedFile] = useState(null);
  const [editingWornOn, setEditingWornOn] = useState('');
  const [editingItemCategoryId, setEditingItemCategoryId] = useState('');
  const [editingSubmitting, setEditingSubmitting] = useState(false);
  const editSaveInProgress = useRef(false);

  const [modalImageUrl, setModalImageUrl] = useState(null);


  useEffect(() => {
    async function loadOutfits() {
      try {
        setError(null);
        const [data, clothingCategories] = await Promise.all([
          apiRequest('/api/outfits', { token }),
          apiRequest('/api/clothing/categories', { token }),
        ]);
        setOutfits(data);
        setCategories(clothingCategories);
        const uncategorized = clothingCategories.find((category) => category.name === 'Uncategorized');
        if (uncategorized) setItemCategoryId(String(uncategorized.id));
      } catch (err) {
        console.error(err);
        setError(`Could not load outfits: ${err.message}`);
      } finally {
        setLoading(false);
      }
    }

    if (token) {
      loadOutfits();
    }
  }, [token]);

  async function handleSubmit(e) {
    e.preventDefault();
    const validationError = validateOutfitForm({ title, selectedFile, wornOn });
    if (validationError) {
      setError(validationError);
      return;
    }

    setError(null);
    setSubmitting(true);

    let uploadedImageUrl;
    try {
      const formData = new FormData();
      formData.append('image', selectedFile);

      const uploadData = await apiRequest('/api/upload', {
        method: 'POST',
        token,
        body: formData,
      });
      uploadedImageUrl = uploadData.imageUrl;

      const itemNames = itemsInput
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);

      const itemCategories = itemCategoryId
        ? itemNames.map((name) => ({ name, categoryId: Number(itemCategoryId) }))
        : undefined;

      const newOutfit = await apiRequest('/api/outfits', {
        method: 'POST',
        token,
        body: {
          title: title.trim(),
          itemNames,
          itemCategories,
          imageUrl: uploadedImageUrl,
          wornOn: wornOn ? `${wornOn}T12:00:00.000Z` : new Date().toISOString(),
        },
      });
      setOutfits((prev) => [newOutfit, ...prev]);
      
      // Reset form fields
      setTitle('');
      setItemsInput('');
      setSelectedFile(null);
      setWornOn('');
      // Also reset the file input visually
      e.target.reset();

    } catch (err) {
      console.error(err);
      await removeUnattachedUpload(uploadedImageUrl, token);
      setError(`Could not create outfit: ${err.message}`);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id) {
    setError(null);

    try {
      await apiRequest(`/api/outfits/${id}`, {
        method: 'DELETE',
        token,
      });

      setOutfits((prev) => prev.filter((o) => o.id !== id));
    } catch (err) {
      console.error(err);
      setError('Could not delete outfit');
    }
  }

  function startEdit(outfit) {
    setEditingId(outfit.id);
    setEditingTitle(outfit.title);
    setEditingItemsInput(outfit.items?.map(item => item.name).join(', ') || '');
    setEditingImageUrl(outfit.imageUrl || '');
    setEditingSelectedFile(null);
    setEditingWornOn(outfit.wornOn ? getLocalDateValue(outfit.wornOn) : '');
    const firstItemCategoryId = outfit.items?.find((item) => item.categoryId)?.categoryId;
    setEditingItemCategoryId(firstItemCategoryId ? String(firstItemCategoryId) : itemCategoryId);
    setError(null);
  }

  function cancelEdit() {
    setEditingId(null);
    setEditingTitle('');
    setEditingItemsInput('');
    setEditingSelectedFile(null);
    setEditingWornOn('');
  }

  async function handleSaveEdit(id) {
    if (editSaveInProgress.current) return;

    const validationError = validateOutfitForm({
      title: editingTitle,
      selectedFile: editingSelectedFile,
      wornOn: editingWornOn,
      requireImage: false,
    });
    if (validationError) {
      setError(validationError);
      return;
    }

    editSaveInProgress.current = true;
    setError(null);
    setEditingSubmitting(true);

    let uploadedImageUrl;
    try {
      let finalImageUrl = editingImageUrl;

      if (editingSelectedFile) {
        const formData = new FormData();
        formData.append('image', editingSelectedFile);

        const uploadData = await apiRequest('/api/upload', {
          method: 'POST',
          token,
          body: formData,
        });
        finalImageUrl = uploadData.imageUrl;
        uploadedImageUrl = uploadData.imageUrl;
      }

      const itemNames = editingItemsInput
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);

      const itemCategories = editingItemCategoryId
        ? itemNames.map((name) => ({ name, categoryId: Number(editingItemCategoryId) }))
        : undefined;

      const updated = await apiRequest(`/api/outfits/${id}`, {
        method: 'PUT',
        token,
        body: {
          title: editingTitle.trim(),
          itemNames,
          itemCategories,
          imageUrl: finalImageUrl,
          wornOn: editingWornOn ? `${editingWornOn}T12:00:00.000Z` : undefined,
        },
      });
      setOutfits((prev) => prev.map((o) => (o.id === id ? updated : o)));
      cancelEdit();
    } catch (err) {
      console.error(err);
      await removeUnattachedUpload(uploadedImageUrl, token);
      setError(`Could not update outfit: ${err.message}`);
    } finally {
      editSaveInProgress.current = false;
      setEditingSubmitting(false);
    }
  }

  const normalizedSearch = search.toLowerCase();

  const filteredOutfits = outfits.filter((o) => {
    const matchesText = !normalizedSearch
      || o.title.toLowerCase().includes(normalizedSearch)
      || (Array.isArray(o.items)
        && o.items.some((item) => item.name.toLowerCase().includes(normalizedSearch)));
    const matchesDate = !dateSearch || getLocalDateValue(o.wornOn) === dateSearch;

    return matchesText && matchesDate;
  });

  return (
    <>
      <main className="outfits-page">
        <header>
          <div>
            <h1>Threaded!</h1>
            {user && <p>Logged in as <strong>{user.email}</strong></p>}
          </div>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button onClick={() => navigate('/closet')}>View Closet</button>
            <button onClick={logout}>Log out</button>
          </div>
        </header>

        <form onSubmit={handleSubmit} className="add-outfit-form" noValidate>
          <h2>Add New Outfit</h2>
          <label htmlFor="outfit-title">Title</label>
          <input
            id="outfit-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Describe your outfit..."
          />
          <label htmlFor="outfit-items">Clothing items</label>
          <input
            id="outfit-items"
            value={itemsInput}
            onChange={(e) => setItemsInput(e.target.value)}
            placeholder="Clothing items (comma separated: blue jeans, white t-shirt)"
          />
          <label htmlFor="outfit-item-category">Category for new items</label>
          <select
            id="outfit-item-category"
            value={itemCategoryId}
            onChange={(event) => setItemCategoryId(event.target.value)}
          >
            {categories.map((category) => (
              <option key={category.id} value={category.id}>{category.name}</option>
            ))}
          </select>
          <label htmlFor="outfit-worn-on">Date worn</label>
          <input
            id="outfit-worn-on"
            type="date"
            value={wornOn}
            onChange={(e) => setWornOn(e.target.value)}
            placeholder="Date worn"
          />
          <label htmlFor="outfit-image">Outfit image</label>
          <input
            id="outfit-image"
            type="file"
            accept="image/png, image/jpeg, image/gif"
            onChange={(e) => setSelectedFile(e.target.files[0])}
          />
          <button type="submit" disabled={submitting}>
            {submitting ? 'Adding...' : 'Add Outfit'}
          </button>
        </form>

        <div className="outfit-search-filters">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by title or item..."
            aria-label="Search by title or item"
            className="search-bar"
          />
          <label className="date-filter" htmlFor="outfit-date-filter">
            Filter by date worn
            <input
              id="outfit-date-filter"
              type="date"
              value={dateSearch}
              onChange={(e) => setDateSearch(e.target.value)}
            />
          </label>
        </div>

        {loading && (
          <div className="loading-state">
            <p>Loading your outfits...</p>
          </div>
        )}
        
        {error && (
          <div className="error-state">
            <strong>⚠️ Error:</strong> {error}
          </div>
        )}

        {!loading && !error && filteredOutfits.length === 0 && outfits.length === 0 && (
          <div className="empty-state">
            <h2>No outfits yet!</h2>
            <p>Start building your digital wardrobe by adding your first outfit above.</p>
          </div>
        )}

        {!loading && !error && filteredOutfits.length === 0 && outfits.length > 0 && (
          <div className="empty-state">
            <h2>No matches found</h2>
            <p>Try a different search term.</p>
          </div>
        )}

        <div className="outfits-grid">
          {filteredOutfits.map((o) => (
            <div key={o.id} className="outfit-card">
              {editingId === o.id ? (
                <div className="edit-outfit-form">
                  <h2>Edit Outfit</h2>
                  <img src={editingImageUrl} alt={editingTitle} />
                  <input
                    value={editingTitle}
                    onChange={(e) => setEditingTitle(e.target.value)}
                    placeholder="Title"
                  />
                  <input
                    value={editingItemsInput}
                    onChange={(e) => setEditingItemsInput(e.target.value)}
                    placeholder="Clothing items (comma separated)"
                  />
                  <input
                    type="date"
                    value={editingWornOn}
                    onChange={(e) => setEditingWornOn(e.target.value)}
                    placeholder="Date worn"
                  />
                  <label htmlFor={`editing-category-${o.id}`}>Category for items</label>
                  <select
                    id={`editing-category-${o.id}`}
                    value={editingItemCategoryId}
                    onChange={(event) => setEditingItemCategoryId(event.target.value)}
                  >
                    {categories.map((category) => (
                      <option key={category.id} value={category.id}>{category.name}</option>
                    ))}
                  </select>
                  <label htmlFor={`editing-image-${o.id}`}>Replace image:</label>
                  <input
                    id={`editing-image-${o.id}`}
                    type="file"
                    accept="image/png, image/jpeg, image/gif"
                    onChange={(e) => setEditingSelectedFile(e.target.files[0])}
                  />
                  <div className="outfit-card-actions">
                    <button disabled={editingSubmitting} onClick={() => handleSaveEdit(o.id)}>
                      {editingSubmitting ? 'Saving...' : 'Save'}
                    </button>
                    <button disabled={editingSubmitting} onClick={cancelEdit}>Cancel</button>
                  </div>
                </div>
              ) : (
                <>
                  <img
                    src={o.imageUrl}
                    alt={o.title}
                    onClick={() => setModalImageUrl(o.imageUrl)}
                    style={{ cursor: 'pointer' }}
                  />
                  <div className="outfit-card-content">
                    <h3>{o.title}</h3>
                    <p>
                      Worn on: {new Date(o.wornOn).toLocaleDateString()}
                    </p>
                    {o.items?.length > 0 && (
                      <div className="outfit-card-tags">
                        {o.items.map((item) => (
                          <span key={item.id}>{item.name}</span>
                        ))}
                      </div>
                    )}
                    <div className="outfit-card-actions">
                      <button onClick={() => startEdit(o)}>Edit</button>
                      <button onClick={() => handleDelete(o.id)}>Delete</button>
                    </div>
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      </main>
      <ImageModal
        imageUrl={modalImageUrl}
        alt="Full size outfit"
        onClose={() => setModalImageUrl(null)}
      />
    </>
  );
}

export default OutfitsPage;
