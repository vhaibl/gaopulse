# Modal Integration Testing Guide

## Quick Test Scenarios

### 1. Spawn Agent Modal

#### Open Modal
1. Navigate to `/orchestration`
2. Click "Spawn Agent" button in header
3. ✓ Modal should appear with backdrop blur
4. ✓ Form should show role selector (default: Researcher)

#### Role Selection
1. Click role dropdown
2. Select each role (Researcher, Architect, Planner, Implementor, Reviewer)
3. ✓ Selection should update immediately

#### Task Assignment (Optional)
1. Type search query in task search box
2. ✓ Task dropdown should populate with matching results
3. Select a task from dropdown
4. ✓ Selected task should be highlighted

#### Submit Valid Form
1. Select role: "Implementor"
2. Leave task assignment empty (idle agent)
3. Click "Spawn Agent"
4. ✓ Button should show loading spinner
5. ✓ Modal should close on success
6. ✓ Agent list should refresh with new agent

#### Error Handling
1. Stop backend server
2. Try to spawn agent
3. ✓ Error message should display in red box
4. ✓ Form should remain open for retry

#### Close Modal
1. Click backdrop (outside modal)
2. ✓ Modal should close
3. Click X button
4. ✓ Modal should close
5. Press ESC key
6. ✓ Modal should close (browser default)

---

### 2. Agent Detail Modal

#### Open Modal
1. Click "View Details" on any agent card
2. ✓ Modal should open with agent data
3. ✓ Loading state should show briefly

#### Agent Information Section
1. Check all metadata fields:
   - ✓ Role displays correctly
   - ✓ Status badge has correct color
   - ✓ Model shows (or "N/A")
   - ✓ Timestamps are formatted properly
   - ✓ Tokens and cost display numbers

#### Performance Metrics
1. Check metrics cards:
   - ✓ Tasks Completed count
   - ✓ Tasks Failed count
   - ✓ Total Tokens formatted (K/M)
   - ✓ Total Cost in USD

#### Run History
1. If runs exist:
   - ✓ Last 10 runs display
   - ✓ Status badges colored correctly
   - ✓ Duration calculated (s/m/h)
   - ✓ Task links work (if task_id present)
2. If no runs:
   - ✓ "No runs recorded yet" message displays

#### Live Output
1. For running agent:
   - ✓ "Live Output" section displays
   - ✓ Last 20 lines of stdout shown
   - ✓ Dark terminal styling
2. For idle/completed agent:
   - ✓ Section is hidden

#### Kill Agent
1. Click "Kill Agent" button
2. ✓ Confirmation dialog appears
3. Click "Cancel"
4. ✓ Nothing happens
5. Click "Kill Agent" again
6. Click "OK"
7. ✓ Button shows loading spinner
8. ✓ Modal closes on success
9. ✓ Agent list refreshes
10. ✓ Agent status updates to "offline"

#### Disabled States
1. Kill button:
   - ✓ Disabled when status is "offline"
   - ✓ Disabled when status is "completed"
   - ✓ Disabled when status is "failed"
2. Pause/Resume buttons:
   - ✓ Always disabled (Coming Soon)

---

### 3. Integration Tests

#### Spawn → View Details Flow
1. Spawn new agent (role: "Researcher")
2. Wait for agent to appear in list
3. Click "View Details" on new agent
4. ✓ Modal opens with correct agent data
5. ✓ Metrics show zeros (new agent)
6. ✓ Run history is empty

#### Multiple Modal Instances
1. Open Spawn Modal
2. Close it
3. Open Detail Modal
4. Close it
5. Open Spawn Modal again
6. ✓ State is reset (no previous selections)

#### Modal Layering
1. Open Detail Modal
2. ✓ z-index: 1000
3. Click backdrop
4. ✓ Modal closes (not page behind)

---

## Responsive Testing

### Desktop (1920x1080)
- ✓ Spawn modal: 600px centered
- ✓ Detail modal: 800px centered
- ✓ Metrics: 4-column grid
- ✓ Spawn button: right-aligned in header

### Tablet (768x1024)
- ✓ Modals: Full-width with padding
- ✓ Metrics: 2-column grid
- ✓ Buttons: Horizontal layout

### Mobile (375x667)
- ✓ Modals: Full-screen, no border radius
- ✓ Metrics: 1-column grid
- ✓ Buttons: Vertical stack
- ✓ Spawn button: Full-width below title

---

## API Testing

### Spawn Agent Endpoint
```bash
curl -X POST http://localhost:3001/api/orchestration/agents \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{
    "role": "researcher",
    "metadata": {}
  }'
```

Expected: `201 Created` with agent object

### Get Agent Details
```bash
curl http://localhost:3001/api/orchestration/agents/AGENT_ID \
  -H "Authorization: Bearer YOUR_TOKEN"
```

Expected: `200 OK` with agent details

### Get Agent Runs
```bash
curl http://localhost:3001/api/orchestration/agents/AGENT_ID/runs?limit=10 \
  -H "Authorization: Bearer YOUR_TOKEN"
```

Expected: `200 OK` with `{ data: Run[] }`

### Kill Agent
```bash
curl -X DELETE http://localhost:3001/api/orchestration/agents/AGENT_ID \
  -H "Authorization: Bearer YOUR_TOKEN"
```

Expected: `200 OK` with success message

---

## Browser Compatibility

Test in:
- ✓ Chrome 120+
- ✓ Firefox 121+
- ✓ Safari 17+
- ✓ Edge 120+

---

## Accessibility Checklist

- ✓ All buttons have clear labels
- ✓ Form inputs have associated labels
- ✓ Close button has aria-label="Close"
- ✓ Error messages are visible
- ✓ Focus management on modal open/close
- ✓ Color contrast meets WCAG AA
- ✓ Keyboard navigation works

---

## Performance Metrics

Expected:
- Modal open: < 100ms
- Data fetch: < 500ms
- Spawn agent: < 1s
- Kill agent: < 500ms

---

## Known Issues / Limitations

1. **Run History Endpoint**: May return empty array if backend not fully seeded
2. **Pause/Resume**: Buttons disabled, awaiting backend implementation
3. **Real-time Stdout**: Currently static preview, needs WebSocket for live updates
4. **Task Search**: No debouncing on search input (React Query handles it)
5. **Validation**: Backend validates role, frontend trusts predefined list

---

## Debugging Tips

### Modal Not Opening
- Check `isOpen` state in parent component
- Verify modal component is rendered (not conditionally removed)
- Check z-index conflicts with other elements

### Data Not Loading
- Open DevTools Network tab
- Check API requests for 401 (auth), 404 (not found), 500 (server error)
- Verify `auth_token` in localStorage
- Check backend server is running on port 3001

### Styling Issues
- Verify CSS variables are defined in root styles
- Check theme switcher (`data-theme="light|dark"`)
- Inspect element to see computed styles
- Clear browser cache and reload

### React Query Issues
- Open React Query DevTools (if installed)
- Check query keys and cache status
- Verify mutation invalidates correct queries
- Check network requests complete successfully
