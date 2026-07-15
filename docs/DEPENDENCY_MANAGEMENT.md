# Dependency Management Guidelines

## Core Principle: Always Use Latest Stable Versions

**Rule:** Always use the latest stable versions of all dependencies unless there's a specific, documented reason not to.

**Why:**
- Security patches and bug fixes
- Performance improvements
- New features and better APIs
- Better compatibility with modern tools
- Reduced technical debt

## Before Adding or Updating Dependencies

### 1. Check Latest Stable Version

**Always search online first** to find the current latest stable version:

```bash
# For npm packages
npm view <package-name> version
npm view <package-name> versions --json | grep -v "alpha\|beta\|rc"

# Or search directly
npm search <package-name>
```

**Online Resources:**
- https://www.npmjs.com/package/<package-name>
- GitHub releases page
- Official documentation

### 2. Verify Stability

Before updating to a new version:
- ✅ Check if it's marked as "latest" (not "beta", "alpha", "rc", "next")
- ✅ Read the changelog for breaking changes
- ✅ Check GitHub issues for major bugs
- ✅ Verify compatibility with other dependencies

### 3. Update Dependencies

```bash
# Update specific package to latest
npm install <package-name>@latest --workspace=<workspace>

# Update all dependencies (review changes carefully)
npm update --workspace=<workspace>

# Check outdated packages
npm outdated
```

## Key Dependencies and Their Sources

### Supabase
- **Package:** `@supabase/supabase-js`
- **Check:** https://www.npmjs.com/package/@supabase/supabase-js
- **Docs:** https://supabase.com/docs
- **Current:** v2.110.5+
- **Update frequency:** Check monthly or when issues arise

### Next.js
- **Package:** `next`
- **Check:** https://www.npmjs.com/package/next
- **Docs:** https://nextjs.org/docs
- **Current:** v15+
- **Update frequency:** Check on major releases (quarterly)

### React
- **Package:** `react`, `react-dom`
- **Check:** https://www.npmjs.com/package/react
- **Docs:** https://react.dev
- **Current:** v19+
- **Update frequency:** Follow Next.js recommendations

### TypeScript
- **Package:** `typescript`
- **Check:** https://www.npmjs.com/package/typescript
- **Docs:** https://www.typescriptlang.org
- **Current:** v5.7+
- **Update frequency:** Minor versions every 2-3 months

## When NOT to Use Latest

Only skip latest versions when:

1. **Breaking Changes Impact Code Significantly**
   - Document the reason in this file
   - Create a TODO to upgrade later
   - Example: Major API redesign requiring full refactor

2. **Known Critical Bugs in Latest Release**
   - Pin to previous stable version
   - Monitor for fix release
   - Document in package.json comments

3. **Dependency Conflicts**
   - One dependency requires older version of shared dep
   - Document the conflict
   - Plan upgrade path

## Version Pinning Strategy

### Development Dependencies
```json
{
  "devDependencies": {
    "typescript": "^5.7.2",  // Caret: allow minor/patch updates
    "prettier": "~3.4.2"      // Tilde: allow patch updates only
  }
}
```

### Production Dependencies
```json
{
  "dependencies": {
    "@supabase/supabase-js": "^2.110.5",  // Caret: safe for well-maintained libs
    "express": "^4.21.2"                   // Caret: battle-tested libraries
  }
}
```

### Exact Pinning (Rare)
```json
{
  "dependencies": {
    "problematic-lib": "1.2.3"  // No prefix: exact version only
  }
}
```
Use exact pinning only for:
- Unstable libraries with frequent breaking changes
- Known to break on minor updates
- Temporarily while investigating issues

## Dependency Audit Checklist

Run this checklist **monthly** or before major releases:

### 1. Check for Outdated Packages
```bash
npm outdated
```

### 2. Security Audit
```bash
npm audit
npm audit fix  # Apply automatic fixes
```

### 3. Update Strategy
- **Patch updates (1.2.3 → 1.2.4):** Apply immediately
- **Minor updates (1.2.0 → 1.3.0):** Review changelog, apply weekly
- **Major updates (1.0.0 → 2.0.0):** Review breaking changes, schedule update

### 4. Test After Updates
```bash
# Run all tests
npm test

# Build all workspaces
npm run build

# Check TypeScript compilation
npm run type-check
```

### 5. Commit Updated Dependencies
```bash
git add package.json package-lock.json
git commit -m "chore: update dependencies to latest stable versions

- @supabase/supabase-js: 2.110.0 → 2.110.5
- next: 16.2.10 → 16.3.0
- typescript: 5.7.1 → 5.7.2

All tests passing. No breaking changes."
```

## Common Update Commands

```bash
# Update all Supabase packages
npm install @supabase/supabase-js@latest @supabase/ssr@latest

# Update all dev dependencies
npm update --save-dev

# Update specific workspace
npm update --workspace=backend

# Force reinstall (after major updates)
rm -rf node_modules package-lock.json
npm install
```

## Resources

### Version Checking
- **npm registry:** https://www.npmjs.com
- **npm trends:** https://npmtrends.com
- **Snyk advisor:** https://snyk.io/advisor
- **Can I Use:** https://caniuse.com (for browser APIs)

### Security
- **npm audit docs:** https://docs.npmjs.com/cli/v10/commands/npm-audit
- **Snyk vulnerability DB:** https://security.snyk.io
- **GitHub Security Advisories:** https://github.com/advisories

### Changelog Aggregators
- **Keep a Changelog:** https://keepachangelog.com
- **Release Notes:** Check each package's GitHub releases

## Anti-Patterns to Avoid

❌ **Don't:**
- Use old versions "because they work"
- Ignore security warnings
- Skip reading changelogs on major updates
- Copy-paste version numbers from tutorials (they're often outdated)
- Use deprecated packages

✅ **Do:**
- Check for latest version before installing
- Read changelogs on updates
- Run tests after updates
- Keep dependencies up to date
- Replace deprecated packages with modern alternatives

## Example: Adding a New Dependency

```bash
# 1. Search for latest version online
# Visit https://www.npmjs.com/package/axios

# 2. Check current latest version
npm view axios version
# Output: 1.7.9

# 3. Install latest
npm install axios@latest --workspace=backend

# 4. Verify installation
grep "axios" backend/package.json
# Output: "axios": "^1.7.9"

# 5. Test
npm test --workspace=backend

# 6. Commit
git add backend/package.json package-lock.json
git commit -m "feat: add axios for HTTP requests (v1.7.9)"
```

---

**Last Updated:** 2026-07-15  
**Next Review:** 2026-08-15

**Maintenance Owner:** Development Team  
**Contact:** Submit PR to update this document
