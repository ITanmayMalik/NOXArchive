import { Component } from "react";

/** A page that fails to load or draw says so, instead of leaving the whole app blank. Moving to another page clears it. */
export default class PageBoundary extends Component {
  state = { failed: null };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidUpdate(previous) { if (previous.at !== this.props.at && this.state.failed) this.setState({ failed: null }); }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <section className="page-failed" role="alert">
        <h2>This page didn’t load</h2>
        <p>Check your connection, then reload. Your work is kept.</p>
        <button type="button" className="primary" onClick={() => location.reload()}>Reload</button>
      </section>
    );
  }
}
