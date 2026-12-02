import { Component } from 'react';
import { ErrorCard } from './ui.jsx';

/** Shows an error card instead of a blank screen if a page fails to render. */
export default class ErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidUpdate(previous) {
    // Moving to another page clears the error.
    if (this.state.error && previous.resetKey !== this.props.resetKey) this.setState({ error: null });
  }

  render() {
    const { error } = this.state;
    if (error) return <ErrorCard error={error} onRetry={() => this.setState({ error: null })} />;
    return this.props.children;
  }
}
