import React, { useEffect, useState, useRef } from "react";
import OpenAI from "openai";
import "./App.css";

const client = new OpenAI({
  apiKey: import.meta.env.VITE_OPENAI_KEY,
  dangerouslyAllowBrowser: true,
});

export default function App() {
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState("title");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [page, setPage] = useState(1);
  const [numFound, setNumFound] = useState(0);
  const [selected, setSelected] = useState(null);
  const [summary, setSummary] = useState("");
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [debounced, setDebounced] = useState("");
  const [featured, setFeatured] = useState([]);
  const abortRef = useRef(null);

  const totalPages = Math.ceil(numFound / 100); // keep using it

  // debounce input
  useEffect(() => {
    const id = setTimeout(() => setDebounced(query.trim()), 400);
    return () => clearTimeout(id);
  }, [query]);

  // Featured books on load
  useEffect(() => {
    async function fetchFeatured() {
      try {
        const res = await fetch(
          "https://openlibrary.org/search.json?q=bestseller&limit=10"
        );
        const data = await res.json();
        setFeatured(data.docs || []);
      } catch (error) {
        console.error("Error fetching featured books:", error);
      }
    }
    fetchFeatured();
  }, []);

  useEffect(() => {
    if (!debounced) {
      setResults([]);
      setNumFound(0);
      setError(null);
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;

    async function fetchBooks() {
      setLoading(true);
      setError(null);
      try {
        const qParam = encodeURIComponent(debounced);
        let url = `https://openlibrary.org/search.json?${mode}=${qParam}&page=${page}`;
        const res = await fetch(url, { signal: controller.signal });
        if (!res.ok) throw new Error(`API error: ${res.status}`);
        const data = await res.json();
        setResults(data.docs || []);
        setNumFound(data.numFound || 0);
      } catch (error) {
        if (error.name !== "AbortError")
          setError(error.message || "Unknown error");
      } finally {
        setLoading(false);
      }
    }

    fetchBooks();
    return () => controller.abort();
  }, [debounced, mode, page]);

  function getCoverUrl(doc) {
    if (doc.cover_i)
      return `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg`;
    if (doc.isbn && doc.isbn.length)
      return `https://covers.openlibrary.org/b/isbn/${doc.isbn[0]}-M.jpg`;
    return null;
  }

  async function fetchSummary(title, author) {
    setSummary("");
    setSummaryLoading(true);
    try {
      const prompt = `Give me a short summary (3-4 sentences) about the book "${title}" by ${author}.`;
      const res = await client.chat.completions.create({
        model: "gpt-4o-mini",
        messages: [{ role: "user", content: prompt }],
      });
      setSummary(res.choices[0].message.content);
    } catch {
      setSummary("⚠️ Could not fetch summary.");
    } finally {
      setSummaryLoading(false);
    }
  }

  function openDetails(doc) {
    setSelected(doc);
    if (doc.title) {
      fetchSummary(doc.title, (doc.author_name && doc.author_name[0]) || "");
    }
  }

  function closeModal() {
    setSelected(null);
    setSummary("");
  }

  function onSearchSubmit(e) {
    e && e.preventDefault();
    setPage(1);
    setDebounced(query.trim());
  }

  // Pagination controls
  function goToPreviousPage() {
    if (page > 1) setPage((prev) => prev - 1);
  }

  function goToNextPage() {
    if (page < totalPages) setPage((prev) => prev + 1);
  }

  return (
    <div className="app-root">
      <header>
        <h1>📚 Book Finder + AI</h1>
        <div className="muted">Search & get AI-powered summaries</div>
      </header>

      {/* Search panel */}
      <form className="search-panel" onSubmit={onSearchSubmit}>
        <div className="search-input">
          <input
            type="text"
            placeholder={`Search by ${mode}`}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <select
          value={mode}
          onChange={(e) => {
            setMode(e.target.value);
            setPage(1);
          }}
        >
          <option value="title">Title</option>
          <option value="author">Author</option>
          <option value="isbn">ISBN</option>
        </select>
        <button type="submit">Search</button>
      </form>

      {/* Featured section */}
      <section className="featured-section">
        <h2>🌟 Featured Books</h2>
        <div className="grid">
          {featured.map((doc) => (
            <article
              key={doc.key}
              className="card"
              onClick={() => openDetails(doc)}
            >
              <div className="cover">
                {getCoverUrl(doc) ? (
                  <img src={getCoverUrl(doc)} alt={`${doc.title} cover`} />
                ) : (
                  <div>No cover</div>
                )}
              </div>
              <div className="meta">
                <h3 className="title">{doc.title}</h3>
                <div className="author">
                  {(doc.author_name && doc.author_name.join(", ")) ||
                    "Unknown author"}
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {error && <div className="error">Error: {error}</div>}
      {!loading && results.length === 0 && debounced && !error && (
        <div className="no-results">No results found.</div>
      )}

      {/* Search results */}
      <div className="grid">
        {results.map((doc) => (
          <article
            key={doc.key}
            className="card"
            onClick={() => openDetails(doc)}
          >
            <div className="cover">
              {getCoverUrl(doc) ? (
                <img src={getCoverUrl(doc)} alt={`${doc.title} cover`} />
              ) : (
                <div>No cover</div>
              )}
            </div>
            <div className="meta">
              <h3 className="title">{doc.title}</h3>
              <div className="author">
                {(doc.author_name && doc.author_name.join(", ")) ||
                  "Unknown author"}
              </div>
              <div className="small">
                First published: {doc.first_publish_year || "—"}
              </div>
            </div>
          </article>
        ))}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="pagination">
          <button onClick={goToPreviousPage} disabled={page === 1}>
            ← Previous
          </button>
          <span>
            Page {page} of {totalPages}
          </span>
          <button onClick={goToNextPage} disabled={page === totalPages}>
            Next →
          </button>
        </div>
      )}

      {/* Modal */}
      {selected && (
        <div className="modal-backdrop" onClick={closeModal}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>{selected.title}</h2>
            <p>
              Author:{" "}
              {(selected.author_name && selected.author_name.join(", ")) ||
                "Unknown"}
            </p>
            <p>First published: {selected.first_publish_year || "—"}</p>

            <h3>AI Summary</h3>
            {summaryLoading ? (
              <p>✨ Asking AI for summary...</p>
            ) : (
              <p>{summary}</p>
            )}

            {/* Link to Open Library */}
            {selected.key && (
              <p>
                🔗 More info:{" "}
                <a
                  href={`https://openlibrary.org${selected.key}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: "#2563eb", textDecoration: "underline" }}
                >
                  Open Library Page
                </a>
              </p>
            )}

            <button onClick={closeModal}>Close</button>
          </div>
        </div>
      )}
    </div>
  );
}
