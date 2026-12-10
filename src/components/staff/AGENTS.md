# Staff shell
- Coach and Owner share the one `StaffLayout` route in `src/App.tsx`; the mode follows the path and `/admin` keeps its own admin guard. A second staff shell makes switching modes remount the header and dock.
- Open guides and other modals only from a control; an unprompted modal locks page scrolling for the whole portal.
- Desktop staff navigation has a persisted icon rail with accessible tooltips; mobile keeps its existing menu and dock so widening reports never removes navigation.
