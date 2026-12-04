import { fireEvent, render, screen, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import ClosetPage from './ClosetPage.jsx';
import { AuthContext } from '../context/AuthContextInstance.js';

const mockAuth = {
  user: { email: 'test@example.com' },
  token: 'token-123',
  isAuthenticated: true,
  loading: false,
  register: vi.fn(),
  login: vi.fn(),
  logout: vi.fn(),
};

const mockCategories = [
  { id: 7, name: 'Tops' },
  { id: 8, name: 'Bottoms' },
  { id: 9, name: 'Uncategorized' },
];

function renderPage() {
  return render(
    <AuthContext.Provider value={mockAuth}>
      <MemoryRouter>
        <ClosetPage />
      </MemoryRouter>
    </AuthContext.Provider>
  );
}

describe('ClosetPage', () => {
  const originalFetch = globalThis.fetch;
  const originalConfirm = globalThis.confirm;

  beforeEach(() => {
    globalThis.fetch = vi.fn();
    globalThis.confirm = vi.fn();
  });

  afterEach(() => {
    cleanup();
    globalThis.fetch = originalFetch;
    globalThis.confirm = originalConfirm;
  });

  it('loads closet items and shows usage counts', async () => {
    globalThis.fetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => [
          { id: 10, name: 'White T-Shirt', categoryId: 7, category: mockCategories[0] },
          { id: 11, name: 'Blue Jeans', categoryId: 8, category: mockCategories[1] },
        ],
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => [
          {
            id: 1,
            title: 'Casual Friday',
            wornOn: '2026-06-30T12:00:00.000Z',
            items: [{ id: 10, name: 'White T-Shirt' }],
          },
          {
            id: 2,
            title: 'Weekend Fit',
            wornOn: '2026-06-29T12:00:00.000Z',
            items: [{ id: 10, name: 'White T-Shirt' }, { id: 11, name: 'Blue Jeans' }],
          },
        ],
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => mockCategories,
      });

    renderPage();

    expect(screen.getByText('Loading your closet...')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: '2 Clothing Items' })).toBeInTheDocument();
    });

    expect(screen.getByRole('button', { name: 'View outfits with White T-Shirt' })).toBeInTheDocument();
    expect(screen.getByText('2 outfits')).toBeInTheDocument();
    expect(screen.getByText('Blue Jeans')).toBeInTheDocument();
    expect(screen.getByText('1 outfit')).toBeInTheDocument();
    expect(screen.getByText(/logged in as/i)).toBeInTheDocument();
    expect(screen.getByText('test@example.com')).toBeInTheDocument();
    expect(screen.getByLabelText('Category for White T-Shirt')).toHaveValue('7');
  });

  it('opens the item detail view when a closet item is clicked', async () => {
    globalThis.fetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => [{ id: 10, name: 'White T-Shirt', categoryId: 7, category: mockCategories[0] }],
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => [
          {
            id: 1,
            title: 'Casual Friday',
            imageUrl: 'https://example.com/outfit-1.jpg',
            wornOn: '2026-06-30T12:00:00.000Z',
            items: [{ id: 10, name: 'White T-Shirt' }],
          },
        ],
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => mockCategories,
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => [
          {
            id: 1,
            title: 'Casual Friday',
            imageUrl: 'https://example.com/outfit-1.jpg',
            wornOn: '2026-06-30T12:00:00.000Z',
            items: [{ id: 10, name: 'White T-Shirt' }],
          },
        ],
      });

    renderPage();

    await waitFor(() => {
      expect(screen.getByText('White T-Shirt')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('White T-Shirt'));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /outfits with "white t-shirt"/i })).toBeInTheDocument();
    });

    expect(screen.getByRole('heading', { name: 'Casual Friday' })).toBeInTheDocument();
    expect(screen.getByText('1 outfit found')).toBeInTheDocument();
  });

  it('shows the empty state when the closet has no items', async () => {
    globalThis.fetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => [],
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => [],
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => mockCategories,
      });

    renderPage();

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Your closet is empty!' })).toBeInTheDocument();
    });

    expect(screen.getByText('Add outfits to automatically build your virtual closet.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add Your First Outfit' })).toBeInTheDocument();
  });

  it('removes a closet item when delete is confirmed', async () => {
    globalThis.confirm.mockReturnValue(true);

    globalThis.fetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => [{ id: 10, name: 'White T-Shirt', categoryId: 7, category: mockCategories[0] }],
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => [],
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => [],
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => mockCategories,
      });

    renderPage();

    await waitFor(() => {
      expect(screen.getByText('White T-Shirt')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTitle('Delete item'));

    await waitFor(() => {
      expect(screen.queryByText('White T-Shirt')).not.toBeInTheDocument();
    });

    expect(globalThis.confirm).toHaveBeenCalledWith('Delete this item from your closet?');
  });

  it('filters by category and saves a changed item category', async () => {
    globalThis.fetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => [
          { id: 10, name: 'White T-Shirt', categoryId: 7, category: mockCategories[0] },
          { id: 11, name: 'Blue Jeans', categoryId: 8, category: mockCategories[1] },
        ],
      })
      .mockResolvedValueOnce({ ok: true, json: async () => [] })
      .mockResolvedValueOnce({ ok: true, json: async () => mockCategories })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          id: 11,
          name: 'Blue Jeans',
          categoryId: 7,
          category: mockCategories[0],
        }),
      });

    renderPage();

    await screen.findByRole('button', { name: 'View outfits with Blue Jeans' });
    fireEvent.change(screen.getByLabelText('Filter by category'), {
      target: { value: '8' },
    });

    expect(screen.getByRole('button', { name: 'View outfits with Blue Jeans' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'View outfits with White T-Shirt' })).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Category for Blue Jeans'), {
      target: { value: '7' },
    });

    await waitFor(() => {
      expect(globalThis.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/api/clothing/11'),
        expect.objectContaining({
          method: 'PUT',
          headers: {
            Authorization: 'Bearer token-123',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ categoryId: 7 }),
        })
      );
    });

    fireEvent.change(screen.getByLabelText('Filter by category'), {
      target: { value: '' },
    });
    await waitFor(() => {
      expect(screen.getByLabelText('Category for Blue Jeans')).toHaveValue('7');
    });
  });
});