import React, { useState } from 'react';

interface Props {
  logoUrl: string;
  flag: string;
  name: string;
  size?: number;
}

export default function CountryLogo({ logoUrl, flag, name, size = 20 }: Props) {
  const [err, setErr] = useState(false);

  if (err || !logoUrl) {
    return (
      <span
        title={name}
        style={{ fontSize: size * 0.9, lineHeight: 1, flexShrink: 0 }}
      >
        {flag}
      </span>
    );
  }

  return (
    <img
      src={logoUrl}
      alt={name}
      title={name}
      onError={() => setErr(true)}
      style={{
        width: size,
        height: size,
        objectFit: 'contain',
        flexShrink: 0,
      }}
    />
  );
}
