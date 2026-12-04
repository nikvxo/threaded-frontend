// src/pages/ClosetPage.jsx
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiRequest } from '../lib/api.js';
import { useAuth } from '../hooks/useAuth.js';
import './ClosetPage.css';

function ClosetPage() {
  const { user, token, logout } = useAuth();
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [categories, setCategories] = useState([]);
  const [categoryFilter, setCategoryFilter] = useState('');
  const [updatingItems, setUpdatingItems] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedItem, setSelectedItem] = useState(null);
  const [itemOutfits, setItemOutfits] = useState([]);

  useEffect(() => {
    async function loadItems() {
      try {
        setError(null);
        
        const [clothingItems, outfits, clothingCategories] = await Promise.all([
          apiRequest('/api/clothing', { token }),
          apiRequest('/api/outfits', { token }),
          apiRequest('/api/clothing/categories', { token }),
        ]);
        
        // Calculate usage count for each item
        const itemsWithUsage = clothingItems.map(item => {
          const usageCount = outfits.filter(outfit => 
            outfit.items && outfit.items.some(i => i.id === item.id)
          ).length;
          
          return {
            ...item,
            usageCount
          };
        }).sort((a, b) => b.usageCount - a.usageCount);
        
        setItems(itemsWithUsage);
        setCategories(clothingCategories);
      } catch (err) {
        console.error(err);
        setError('Could not load your closet');
      } finally {
        setLoading(false);
      }
    }

    if (token) {
      loadItems();
    }
  }, [token]);

  async function updateItemCategory(item, categoryId) {
    const nextCategoryId = Number(categoryId);
    if (!nextCategoryId || nextCategoryId === item.categoryId) return;

    setError(null);
    setUpdatingItems((previous) => ({ ...previous, [item.id]: true }));

    try {
      const updatedItem = await apiRequest(`/api/clothing/${item.id}`, {
        token,
        method: 'PUT',
        body: { categoryId: nextCategoryId },
      });

      setItems((previous) => previous.map((current) =>
        current.id === item.id
          ? { ...current, ...updatedItem, usageCount: current.usageCount }
          : current
      ));
    } catch (err) {
      console.error(err);
      setError(`Could not update category for ${item.name}: ${err.message}`);
    } finally {
      setUpdatingItems((previous) => ({ ...previous, [item.id]: false }));
    }
  }

  async function viewItemOutfits(item) {
    setSelectedItem(item);
    try {
      // Fetch all outfits and filter by this clothing item
      const allOutfits = await apiRequest('/api/outfits', { token });
      
      // Filter outfits that contain this item
      const filtered = allOutfits.filter(outfit => 
        outfit.items && outfit.items.some(i => i.id === item.id)
      ).sort((a, b) => new Date(b.wornOn) - new Date(a.wornOn));
      
      setItemOutfits(filtered);
    } catch (err) {
      console.error(err);
      setError('Could not load outfits for this item');
    }
  }

  async function handleDeleteItem(itemId) {
    if (!confirm('Delete this item from your closet?')) return;
    
    try {
      await apiRequest(`/api/clothing/${itemId}`, {
        token,
        method: 'DELETE',
      });
      
      // Remove from state
      setItems(prev => prev.filter(item => item.id !== itemId));
      
      // If this was the selected item, clear selection
      if (selectedItem?.id === itemId) {
        setSelectedItem(null);
        setItemOutfits([]);
      }
    } catch (err) {
      console.error(err);
      setError('Could not delete item');
    }
  }

  return (
    <main className="closet-page">
      <header>
        <div>
          <h1>Your Virtual Closet</h1>
          {user && <p>Logged in as <strong>{user.email}</strong></p>}
        </div>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button onClick={() => navigate('/outfits')}>View Outfits</button>
          <button onClick={logout}>Log out</button>
        </div>
      </header>

      {loading && (
        <div className="loading-state">
          <p>Loading your closet...</p>
        </div>
      )}

      {error && (
        <div className="error-state">
          <strong>⚠️ Error:</strong> {error}
        </div>
      )}

      {!loading && !error && items.length === 0 && (
        <div className="empty-state">
          <h2>Your closet is empty!</h2>
          <p>Add outfits to automatically build your virtual closet.</p>
          <button onClick={() => navigate('/outfits')}>Add Your First Outfit</button>
        </div>
      )}

      {!loading && items.length > 0 && !selectedItem && (
        <div className="closet-content">
          <div className="closet-stats">
            <h2>{items.length} Clothing Items</h2>
            <p>Choose an item to see outfits, or update its category.</p>
          </div>

          <label className="category-filter-label" htmlFor="category-filter">
            Filter by category
            <select
              id="category-filter"
              value={categoryFilter}
              onChange={(event) => setCategoryFilter(event.target.value)}
            >
              <option value="">All categories</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>{category.name}</option>
              ))}
            </select>
          </label>
          
          <div className="items-grid">
            {items
              .filter((item) => !categoryFilter || String(item.categoryId) === categoryFilter)
              .map((item) => (
              <div 
                key={item.id} 
                className="item-card"
              >
                <button
                  type="button"
                  className="item-select-btn"
                  onClick={() => viewItemOutfits(item)}
                  aria-label={`View outfits with ${item.name}`}
                >
                  <div className="item-name">{item.name}</div>
                  <div className="item-count">{item.usageCount} outfit{item.usageCount !== 1 ? 's' : ''}</div>
                </button>
                <label className="item-category-label">
                  Category
                  <select
                    aria-label={`Category for ${item.name}`}
                    value={item.categoryId}
                    disabled={Boolean(updatingItems[item.id])}
                    onChange={(event) => updateItemCategory(item, event.target.value)}
                  >
                    {categories.map((category) => (
                      <option key={category.id} value={category.id}>{category.name}</option>
                    ))}
                  </select>
                </label>
                <button 
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeleteItem(item.id);
                  }}
                  className="delete-item-btn"
                  title="Delete item"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
          {items.filter((item) => !categoryFilter || String(item.categoryId) === categoryFilter).length === 0 && (
            <p className="category-empty-state">No clothing items in this category.</p>
          )}
        </div>
      )}

      {selectedItem && (
        <div className="item-detail">
          <button onClick={() => setSelectedItem(null)} className="back-button">
            ← Back to Closet
          </button>
          
          <h2>Outfits with "{selectedItem.name}"</h2>
          <p className="outfit-count">{itemOutfits.length} outfit{itemOutfits.length !== 1 ? 's' : ''} found</p>

          <div className="outfits-grid">
            {itemOutfits.map((outfit) => (
              <div key={outfit.id} className="outfit-card">
                <img src={outfit.imageUrl} alt={outfit.title} />
                <div className="outfit-card-content">
                  <h3>{outfit.title}</h3>
                  <p className="date">
                    {new Date(outfit.wornOn).toLocaleDateString('en-US', {
                      weekday: 'short',
                      year: 'numeric',
                      month: 'short',
                      day: 'numeric'
                    })}
                  </p>
                  {outfit.items?.length > 0 && (
                    <div className="outfit-tags">
                      {outfit.items.map((item) => (
                        <span 
                          key={item.id}
                          className={item.id === selectedItem.id ? 'highlighted' : ''}
                        >
                          {item.name}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </main>
  );
}

export default ClosetPage;
