import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
export default function NotFoundPage() {
  return (
    <div className="flex flex-col items-center justify-center py-24 text-center">
      <p className="text-5xl font-bold text-muted-foreground">404</p>
      <p className="mt-2 text-lg font-medium">Page not found</p>
      <p className="text-sm text-muted-foreground">It may have moved, or you may not have access to it.</p>
      <Button asChild className="mt-4"><Link to="/">Back to dashboard</Link></Button>
    </div>
  );
}
