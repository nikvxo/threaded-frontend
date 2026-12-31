import { fireEvent, render, screen, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import OutfitsPage from './OutfitsPage.jsx';
import { AuthContext } from '../context/AuthContextInstance.js';

const mockCategories = [
  { id: 7, name: 'Tops' },
  { id: 8, name: 'Bottoms' },
  { id: 9, name: 'Uncategorized' },
];

const mockAuth = {
  user: { email: 'test@example.com' },
  token: 'token-123',
  isAuthenticated: true,
  loading: false,
  register: vi.fn(),
  login: vi.fn(),
  logout: vi.fn(),
};

function renderPage() {
  return render(
    <AuthContext.Provider value={mockAuth}>
      <MemoryRouter>
        <OutfitsPage />
      </MemoryRouter>
    </AuthContext.Provider>
  );
}

describe('OutfitsPage', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    globalThis.fetch = vi.fn();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    globalThis.fetch = originalFetch;
  });

  it('loads and renders outfits for the signed-in user', async () => {
    globalThis.fetch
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
      .mockResolvedValueOnce({ ok: true, json: async () => mockCategories });

    renderPage();

    expect(screen.getByText('Loading your outfits...')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Casual Friday' })).toBeInTheDocument();
    });

    expect(screen.getByText(/logged in as/i)).toBeInTheDocument();
    expect(screen.getByText('test@example.com')).toBeInTheDocument();
    expect(screen.getByText(/white t-shirt/i)).toBeInTheDocument();
    expect(globalThis.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/outfits'),
      expect.objectContaining({
        headers: {
          Authorization: 'Bearer token-123',
        },
      })
    );
  });

  it('filters outfits by title, item name, and worn date', async () => {
    globalThis.fetch
      .mockResolvedValueOnce({
      ok: true,
      json: async () => [
        {
          id: 1,
          title: 'Work Uniform',
          imageUrl: 'https://example.com/outfit-1.jpg',
          wornOn: '2026-06-29T12:00:00.000Z',
          items: [{ id: 10, name: 'Blue Button Up' }],
        },
        {
          id: 2,
          title: 'Gym Fit',
          imageUrl: 'https://example.com/outfit-2.jpg',
          wornOn: '2026-06-28T12:00:00.000Z',
          items: [{ id: 11, name: 'Running Shorts' }],
        },
      ],
    })
      .mockResolvedValueOnce({ ok: true, json: async () => mockCategories });

    renderPage();

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Work Uniform' })).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText('Search by title or item...'), {
      target: { value: 'gym' },
    });

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Gym Fit' })).toBeInTheDocument();
    });

    expect(screen.queryByRole('heading', { name: 'Work Uniform' })).toBeNull();

    fireEvent.change(screen.getByPlaceholderText('Search by title or item...'), {
      target: { value: '' },
    });
    fireEvent.change(screen.getByLabelText('Filter by date worn'), {
      target: { value: '2026-06-29' },
    });

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Work Uniform' })).toBeInTheDocument();
    });
    expect(screen.queryByRole('heading', { name: 'Gym Fit' })).toBeNull();
  });

  it('rejects an unsupported image before making an upload request', async () => {
    globalThis.fetch
      .mockResolvedValueOnce({ ok: true, json: async () => [] })
      .mockResolvedValueOnce({ ok: true, json: async () => mockCategories });

    renderPage();

    fireEvent.change(screen.getByLabelText('Title'), {
      target: { value: 'New Outfit' },
    });
    fireEvent.change(screen.getByLabelText('Outfit image'), {
      target: {
        files: [new File(['not an image'], 'notes.txt', { type: 'text/plain' })],
      },
    });
    fireEvent.submit(screen.getByRole('button', { name: 'Add Outfit' }).closest('form'));

    expect(await screen.findByText('Use a PNG, JPEG, or GIF image.')).toBeInTheDocument();
    expect(globalThis.fetch).toHaveBeenCalledTimes(2);
    expect(globalThis.fetch.mock.calls.some(([, options]) => options?.method === 'POST')).toBe(false);
  });

  it('rejects images larger than the backend upload limit', async () => {
    globalThis.fetch
      .mockResolvedValueOnce({ ok: true, json: async () => [] })
      .mockResolvedValueOnce({ ok: true, json: async () => mockCategories });

    renderPage();

    fireEvent.change(screen.getByLabelText('Title'), {
      target: { value: 'New Outfit' },
    });
    fireEvent.change(screen.getByLabelText('Outfit image'), {
      target: {
        files: [new File(['x'.repeat(5 * 1024 * 1024 + 1)], 'large.png', { type: 'image/png' })],
      },
    });
    fireEvent.submit(screen.getByRole('button', { name: 'Add Outfit' }).closest('form'));

    expect(await screen.findByText('Images must be 5 MB or smaller.')).toBeInTheDocument();
    expect(globalThis.fetch).toHaveBeenCalledTimes(2);
  });

  it.each([
    {
      description: 'unsupported image types',
      file: new File(['not an image'], 'notes.txt', { type: 'text/plain' }),
      message: 'Use a PNG, JPEG, or GIF image.',
    },
    {
      description: 'images larger than the backend upload limit',
      file: new File(['x'.repeat(5 * 1024 * 1024 + 1)], 'large.png', { type: 'image/png' }),
      message: 'Images must be 5 MB or smaller.',
    },
  ])('rejects $description before uploading an edit replacement', async ({ file, message }) => {
    globalThis.fetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => [
          {
            id: 1,
            title: 'Casual Friday',
            imageUrl: 'https://example.com/outfit-1.jpg',
            wornOn: '2026-06-30T12:00:00.000Z',
            items: [],
          },
        ],
      })
      .mockResolvedValueOnce({ ok: true, json: async () => mockCategories });

    renderPage();
    await screen.findByRole('heading', { name: 'Casual Friday' });

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    fireEvent.change(screen.getByLabelText('Replace image:'), {
      target: { files: [file] },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(globalThis.fetch).toHaveBeenCalledTimes(2);
  });

  it('shows a validation error instead of silently ignoring a blank edit title', async () => {
    globalThis.fetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => [
          {
            id: 1,
            title: 'Casual Friday',
            imageUrl: 'https://example.com/outfit-1.jpg',
            wornOn: '2026-06-30T12:00:00.000Z',
            items: [],
          },
        ],
      })
      .mockResolvedValueOnce({ ok: true, json: async () => mockCategories });

    renderPage();
    await screen.findByRole('heading', { name: 'Casual Friday' });

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    fireEvent.change(screen.getByPlaceholderText('Title'), {
      target: { value: '   ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('A title is required.')).toBeInTheDocument();
    expect(globalThis.fetch).toHaveBeenCalledTimes(2);
  });

  it('saves an edit without requiring a replacement image', async () => {
    globalThis.fetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => [
          {
            id: 1,
            title: 'Casual Friday',
            imageUrl: 'https://example.com/outfit-1.jpg',
            wornOn: '2026-06-30T12:00:00.000Z',
            items: [],
          },
        ],
      })
      .mockResolvedValueOnce({ ok: true, json: async () => mockCategories })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          id: 1,
          title: 'Updated Friday',
          imageUrl: 'https://example.com/outfit-1.jpg',
          wornOn: '2026-06-30T12:00:00.000Z',
          items: [],
        }),
      });

    renderPage();
    await screen.findByRole('heading', { name: 'Casual Friday' });

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    fireEvent.change(screen.getByPlaceholderText('Title'), {
      target: { value: 'Updated Friday' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(globalThis.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/api/outfits/1'),
        expect.objectContaining({
          method: 'PUT',
          body: expect.stringContaining('"imageUrl":"https://example.com/outfit-1.jpg"'),
        })
      );
    });
  });

  it('shows a pending state and prevents cancel while saving an edit', async () => {
    let resolveUpdate;
    const updateResponse = new Promise((resolve) => {
      resolveUpdate = resolve;
    });

    globalThis.fetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => [
          {
            id: 1,
            title: 'Casual Friday',
            imageUrl: 'https://example.com/outfit-1.jpg',
            wornOn: '2026-06-30T12:00:00.000Z',
            items: [],
          },
        ],
      })
      .mockResolvedValueOnce({ ok: true, json: async () => mockCategories })
      .mockReturnValueOnce(updateResponse);

    renderPage();
    await screen.findByRole('heading', { name: 'Casual Friday' });

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    fireEvent.change(screen.getByPlaceholderText('Title'), {
      target: { value: 'Updated Friday' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByRole('button', { name: 'Saving...' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    expect(globalThis.fetch).toHaveBeenCalledTimes(3);

    resolveUpdate({
      ok: true,
      json: async () => ({
        id: 1,
        title: 'Updated Friday',
        imageUrl: 'https://example.com/outfit-1.jpg',
        wornOn: '2026-06-30T12:00:00.000Z',
        items: [],
      }),
    });

    expect(await screen.findByRole('heading', { name: 'Updated Friday' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument();
  });

  it('rejects an edit date after the user local calendar day', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-06-30T06:30:00.000Z'));

    globalThis.fetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => [
          {
            id: 1,
            title: 'Casual Friday',
            imageUrl: 'https://example.com/outfit-1.jpg',
            wornOn: new Date(2026, 5, 29, 12).toISOString(),
            items: [],
          },
        ],
      })
      .mockResolvedValueOnce({ ok: true, json: async () => mockCategories });

    renderPage();
    await screen.findByRole('heading', { name: 'Casual Friday' });

    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowValue = [
      tomorrow.getFullYear(),
      String(tomorrow.getMonth() + 1).padStart(2, '0'),
      String(tomorrow.getDate()).padStart(2, '0'),
    ].join('-');

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    fireEvent.change(screen.getAllByPlaceholderText('Date worn')[1], {
      target: { value: tomorrowValue },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('The date worn cannot be in the future.')).toBeInTheDocument();
    expect(globalThis.fetch).toHaveBeenCalledTimes(2);
  });

  it('loads an edited outfit date using the local calendar day', async () => {
    const wornOn = '2026-06-30T01:00:00.000Z';
    const expectedDate = new Date(wornOn);
    const expectedValue = [
      expectedDate.getFullYear(),
      String(expectedDate.getMonth() + 1).padStart(2, '0'),
      String(expectedDate.getDate()).padStart(2, '0'),
    ].join('-');

    globalThis.fetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => [
          {
            id: 1,
            title: 'Casual Friday',
            imageUrl: 'https://example.com/outfit-1.jpg',
            wornOn,
            items: [],
          },
        ],
      })
      .mockResolvedValueOnce({ ok: true, json: async () => mockCategories });

    renderPage();
    await screen.findByRole('heading', { name: 'Casual Friday' });

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));

    expect(screen.getAllByPlaceholderText('Date worn')[1]).toHaveValue(expectedValue);
  });

  it('cleans up an uploaded image when outfit creation fails', async () => {
    globalThis.fetch
      .mockResolvedValueOnce({ ok: true, json: async () => [] })
      .mockResolvedValueOnce({ ok: true, json: async () => mockCategories })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ imageUrl: 'https://example.com/unused.png' }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 500,
        statusText: 'Internal Server Error',
        headers: { get: () => 'application/json' },
        json: async () => ({ error: 'Could not create outfit' }),
      })
      .mockResolvedValueOnce({ ok: true, status: 204 });

    renderPage();
    await screen.findByLabelText('Category for new items');

    fireEvent.change(screen.getByLabelText('Title'), {
      target: { value: 'Failed outfit' },
    });
    fireEvent.change(screen.getByLabelText('Outfit image'), {
      target: {
        files: [new File(['image'], 'outfit.png', { type: 'image/png' })],
      },
    });
    fireEvent.submit(screen.getByRole('button', { name: 'Add Outfit' }).closest('form'));

    expect(await screen.findByText(/could not create outfit/i)).toBeInTheDocument();
    expect(globalThis.fetch).toHaveBeenCalledTimes(5);
    expect(globalThis.fetch).toHaveBeenLastCalledWith(
      expect.stringContaining('/api/upload'),
      expect.objectContaining({
        method: 'DELETE',
        body: JSON.stringify({ imageUrl: 'https://example.com/unused.png' }),
      })
    );
  });

  it('creates categorized outfit items in the API request', async () => {
    globalThis.fetch
      .mockResolvedValueOnce({ ok: true, json: async () => [] })
      .mockResolvedValueOnce({ ok: true, json: async () => mockCategories })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ imageUrl: 'https://example.com/upload.jpg' }) })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          id: 1,
          title: 'Office Fit',
          imageUrl: 'https://example.com/upload.jpg',
          wornOn: '2026-12-22T12:00:00.000Z',
          items: [{ id: 10, name: 'White Shirt' }, { id: 11, name: 'Navy Trousers' }],
        }),
      });

    renderPage();
    await screen.findByLabelText('Category for new items');

    fireEvent.change(screen.getByLabelText('Title'), {
      target: { value: 'Office Fit' },
    });
    fireEvent.change(screen.getByLabelText('Clothing items'), {
      target: { value: 'White Shirt, Navy Trousers' },
    });
    fireEvent.change(screen.getByLabelText('Outfit image'), {
      target: {
        files: [new File(['image'], 'office.png', { type: 'image/png' })],
      },
    });
    fireEvent.change(screen.getByLabelText('Category for new items'), {
      target: { value: '7' },
    });
    fireEvent.submit(screen.getByRole('button', { name: 'Add Outfit' }).closest('form'));

    await waitFor(() => {
      expect(globalThis.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/api/outfits'),
        expect.objectContaining({
          method: 'POST',
          body: expect.stringContaining('itemCategories'),
        })
      );
    });

    const outfitCall = globalThis.fetch.mock.calls.find(([url, options]) =>
      String(url).includes('/api/outfits') && options?.method === 'POST'
    );
    expect(JSON.parse(outfitCall[1].body)).toMatchObject({
      itemNames: ['White Shirt', 'Navy Trousers'],
      itemCategories: [
        { name: 'White Shirt', categoryId: 7 },
        { name: 'Navy Trousers', categoryId: 7 },
      ],
    });
  });

  it('shows a useful message when loading outfits fails', async () => {
    globalThis.fetch
      .mockResolvedValueOnce({
        ok: false,
        status: 503,
        statusText: 'Service Unavailable',
        headers: { get: () => 'application/json' },
        json: async () => ({ error: 'Outfit service is unavailable' }),
      })
      .mockResolvedValueOnce({ ok: true, json: async () => mockCategories });

    renderPage();

    expect(await screen.findByText(/outfit service is unavailable/i)).toBeInTheDocument();
    expect(screen.queryByText('Loading your outfits...')).not.toBeInTheDocument();
  });
});