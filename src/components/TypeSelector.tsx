import React, { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, ChevronRight } from "lucide-react";

const TYPES_GROUPS = [
  {
    label: "UUID",
    options: ["uuid"]
  },
  {
    label: "Numeric",
    options: ["smallint", "integer", "bigint", "decimal(10,2)", "numeric(10,2)", "real", "double precision", "serial", "bigserial", "smallserial", "money"]
  },
  {
    label: "Character",
    options: ["char(10)", "varchar(255)", "text"]
  },
  {
    label: "Boolean",
    options: ["boolean"]
  },
  {
    label: "Date & Time",
    options: ["date", "time", "timestamp", "timestamptz", "interval"]
  },
  {
    label: "JSON",
    options: ["json", "jsonb"]
  },
  {
    label: "Arrays",
    options: ["integer[]", "text[]", "varchar(100)[]"]
  },
  {
    label: "Binary & Bit",
    options: ["bytea", "bit", "bit varying"]
  },
  {
    label: "Ranges",
    options: ["int4range", "int8range", "numrange", "tsrange", "tstzrange", "daterange"]
  },
  {
    label: "Object IDs",
    options: ["oid"]
  },
  {
    label: "Custom",
    options: ["enum", "composite", "domain"]
  },
  {
    label: "Network",
    options: ["inet", "cidr", "macaddr"]
  },
  {
    label: "Geometric",
    options: ["point", "line", "lseg", "box", "path", "polygon", "circle"]
  },
  {
    label: "XML",
    options: ["xml"]
  },
  {
    label: "Full Text Search",
    options: ["tsvector", "tsquery"]
  }
];

export function TypeSelector({ value, onChange }: { value: string, onChange: (v: string) => void }) {
  const [isOpen, setIsOpen] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const containerRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [dropdownStyle, setDropdownStyle] = useState<React.CSSProperties>({});

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      const isOutsideContainer = containerRef.current && !containerRef.current.contains(event.target as Node);
      const isOutsideDropdown = dropdownRef.current && !dropdownRef.current.contains(event.target as Node);
      if (isOutsideContainer && isOutsideDropdown) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    if (isOpen && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      setDropdownStyle({
        top: rect.bottom + 4,
        left: rect.left,
        width: 200, // Slightly wider to look nice
      });
    }
  }, [isOpen]);

  const toggleGroup = (label: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setExpandedGroups(prev => ({ ...prev, [label]: !prev[label] }));
  };

  return (
    <div className="relative w-full" ref={containerRef}>
      <div 
        className="w-full bg-transparent border-none outline-none text-[var(--text-primary)] font-mono text-sm focus:ring-1 focus:ring-[var(--accent-blue)] rounded px-1 flex items-center justify-between cursor-pointer"
        onClick={() => setIsOpen(!isOpen)}
      >
        <span>{value}</span>
        <ChevronDown className="w-3 h-3 text-[var(--text-muted)]" />
      </div>

      {isOpen && createPortal(
        <div 
          ref={dropdownRef}
          style={dropdownStyle}
          className="fixed max-h-64 overflow-y-auto bg-[var(--bg-elevated)] border border-[var(--surface-border)] rounded shadow-xl z-[9999] py-1"
        >
          {TYPES_GROUPS.map((group) => (
            <div key={group.label} className="flex flex-col">
              <div 
                className="flex items-center space-x-1 px-2 py-1 hover:bg-[var(--bg-hover)] cursor-pointer text-xs font-bold text-[var(--text-muted)]"
                onClick={(e) => toggleGroup(group.label, e)}
              >
                {expandedGroups[group.label] ? (
                  <ChevronDown className="w-3 h-3" />
                ) : (
                  <ChevronRight className="w-3 h-3" />
                )}
                <span>{group.label}</span>
              </div>
              
              {expandedGroups[group.label] && (
                <div className="flex flex-col">
                  {group.options.map(opt => (
                    <div
                      key={opt}
                      className={`px-6 py-1 text-xs font-mono cursor-pointer hover:bg-[var(--accent-blue)] hover:text-[var(--text-primary)] transition-colors ${value === opt ? "bg-[var(--accent-blue)]/20 text-[var(--accent-blue)]" : "text-[var(--text-primary)]"}`}
                      onClick={() => {
                        onChange(opt);
                        setIsOpen(false);
                      }}
                    >
                      {opt}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>,
        document.body
      )}
    </div>
  );
}
