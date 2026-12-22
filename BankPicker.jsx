import React, { useState, useId } from "react";
import { directory } from "./bankDirectory.js";

export default function BankPicker() {
  const id = useId();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const words = query.trim().toLowerCase().split(/\s+/);
  const matches = directory.filter((bank) =>
    words.every((word) => bank.search.includes(word)),
  );
  const selected = matches.find((bank) => bank.name === query);
  const options = selected ? directory : matches;
  function choose(bank) {
    setQuery(bank.name);
    setIndex(directory.indexOf(bank));
    setOpen(false);
  }
  function reveal(i) {
    setIndex(i);
    requestAnimationFrame(() =>
      document
        .getElementById(id + "-" + i)
        ?.scrollIntoView({ block: "nearest" }),
    );
  }
  return (
    <div className="bank-picker">
      <label htmlFor={id}>Nama bank</label>
      <input type="hidden" name="bank" value={selected?.name || ""} />
      <input
        id={id}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={id + "-choices"}
        aria-activedescendant={
          open && options[index] ? id + "-" + index : undefined
        }
        required
        value={query}
        autoComplete="off"
        placeholder="Cari nama bank"
        onFocus={(e) => {
          e.target.select();
          setOpen(true);
          reveal(index);
        }}
        onClick={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
          reveal(0);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            setOpen(false);
            return;
          }
          if (e.key === "Enter" && open) {
            e.preventDefault();
            if (options[index]) choose(options[index]);
          }
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            setOpen(true);
            reveal(
              Math.max(
                0,
                Math.min(
                  options.length - 1,
                  index + (e.key === "ArrowDown" ? 1 : -1),
                ),
              ),
            );
          }
        }}
      />
      <div
        id={id + "-choices"}
        role="listbox"
        aria-label="Daftar bank"
        hidden={!open}
      >
        {open &&
          options.map((bank, i) => (
            <div
              key={bank.code}
              role="option"
              id={id + "-" + i}
              aria-selected={i === index}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(bank)}
            >
              {bank.alias && <b>{bank.alias} · </b>}
              {bank.name}
            </div>
          ))}
        {!options.length && <div>Tidak ditemukan. Coba nama resmi bank.</div>}
      </div>
      {selected && <div className="bank-selection">{selected.name}</div>}
    </div>
  );
}
