/** @type {import('next').NextConfig} */
const nextConfig = {
  // Netlify sets CONTEXT while building. lib/brackets.ts uses it to keep votes
  // from preview builds away from the live site's votes.
  env: { BRACKET_CONTEXT: process.env.CONTEXT || "" },
};

module.exports = nextConfig;
