import ProjectList from './ProjectList.jsx';
import BrandPanel from './BrandPanel.jsx';

export default function Sidebar() {
  return (
    <aside className="sidebar">
      <ProjectList />
      <BrandPanel />
    </aside>
  );
}
